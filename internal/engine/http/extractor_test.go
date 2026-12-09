package http

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"encoding/binary"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"uploaderplus/internal/events"
)

func TestPornhubObfuscatedJSVars(t *testing.T) {
	webpage := `
	<script type="text/javascript">
		var flashvars_12345 = {"video_title":"Sample Pornhub Video"};
		var p1="https://cdn.pornhub.com/";
		var /*comment*/p2="video_720p.mp4";
		var/*trick*/ quality_720p = p1 + /*noise*/ p2;
		flashvars_12345.quality_720p = quality_720p;
	</script>
	`
	client, _ := newPornhubHTTPClient("pc")
	var formats []ExtractedFormat
	seen := make(map[string]bool)
	parsePornhubObfuscatedJSVars(context.Background(), client, webpage, "https://www.pornhub.com/view_video.php?viewkey=12345", nil, &formats, seen)

	if len(formats) != 1 {
		t.Fatalf("expected 1 obfuscated format extracted, got %d", len(formats))
	}
	want := "https://cdn.pornhub.com/video_720p.mp4"
	if formats[0].URL != want {
		t.Fatalf("parsePornhubObfuscatedJSVars URL = %q, want %q", formats[0].URL, want)
	}
}

func TestYtDlpValidation(t *testing.T) {
	ctx := context.Background()

	// Should reject flag injection in URL
	if _, err := tryYtDlpBinaryFallback(ctx, "-o /tmp/pwned", nil); err == nil {
		t.Errorf("expected error for URL starting with dash")
	}

	// Should reject file:// or non-http(s) schemes
	if _, err := tryYtDlpBinaryFallback(ctx, "file:///etc/passwd", nil); err == nil {
		t.Errorf("expected error for file:// scheme")
	}

	// Valid http scheme passes URL checks
	_, _ = tryYtDlpBinaryFallback(ctx, "https://www.youtube.com/watch?v=sample12345", map[string]string{
		"X-Custom":           "SafeValue",
		"Bad:Header":         "Val",
		"Injected\r\nHeader": "Val",
	})
}

func TestPornhubExtractorAndRemoteGetMedia(t *testing.T) {
	var serverURL string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/view_video.php":
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			fmt.Fprintf(w, `<!DOCTYPE html><html><head><title>Awesome Demo Video - Pornhub.com</title></head><body>
			<script type="text/javascript">
				var flashvars_654321 = {
					"video_title": "Awesome Demo Video",
					"image_url": "%s/thumb.jpg",
					"video_duration": "185",
					"mediaDefinitions": [
						{
							"defaultQuality": true,
							"format": "mp4",
							"videoUrl": "%s/video/get_media?s=secret123",
							"remote": true
						},
						{
							"defaultQuality": false,
							"format": "hls",
							"videoUrl": "%s/hls/master.m3u8",
							"quality": "720"
						}
					]
				};
				var u1="https://cdn.example.com/";
				var u2="fallback_480p.mp4";
				var quality_480p = u1 + u2;
			</script>
			</body></html>`, serverURL, serverURL, serverURL)

		case "/video/get_media":
			w.Header().Set("Content-Type", "application/json")
			fmt.Fprintf(w, `[
				{"format":"mp4","quality":"1080","videoUrl":"%s/stream/video_1080p.mp4"},
				{"format":"mp4","quality":"720","videoUrl":"%s/stream/video_720p.mp4"}
			]`, serverURL, serverURL)

		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	serverURL = srv.URL

	res, err := extractPornhub(context.Background(), srv.URL+"/view_video.php?viewkey=ph654321", nil)
	if err != nil {
		t.Fatalf("extractPornhub failed: %v", err)
	}

	if res.Title != "Awesome Demo Video" {
		t.Fatalf("unexpected Title %q", res.Title)
	}
	if res.Duration != 185 {
		t.Fatalf("unexpected Duration %d, want 185", res.Duration)
	}
	// Best format should be 1080p direct MP4 from remote get_media endpoint
	wantBest := srv.URL + "/stream/video_1080p.mp4"
	if res.BestFormat.URL != wantBest {
		t.Fatalf("BestFormat.URL = %q, want %q", res.BestFormat.URL, wantBest)
	}
	if res.BestFormat.Height != 1080 {
		t.Fatalf("BestFormat.Height = %d, want 1080", res.BestFormat.Height)
	}
	if len(res.Formats) < 3 {
		t.Fatalf("expected at least 3 formats (1080p, 720p, 480p, hls), got %d", len(res.Formats))
	}
}

func TestXVideosSpankBangXHamsterExtractors(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/xvideos/video1":
			fmt.Fprint(w, `<html><script>
				html5player.setVideoTitle('XVideos Sample Clip');
				html5player.setVideoUrlLow('https://cdn.xvideos.com/low_360p.mp4');
				html5player.setVideoUrlHigh('https://cdn.xvideos.com/high_1080p.mp4');
				html5player.setVideoHLS('https://cdn.xvideos.com/hls.m3u8');
			</script></html>`)
		case "/spankbang/video2":
			fmt.Fprint(w, `<html><head><meta property="og:title" content="SpankBang 4K Test"/></head>
			<script>
				var stream_data = {'720p': ['https://cdn.spankbang.com/720p.mp4'], '1080p': ['https://cdn.spankbang.com/1080p.mp4']};
			</script></html>`)
		case "/xhamster/video3":
			fmt.Fprint(w, `<html><script>
				window.initials = {"videoModel":{"title":"xHamster HD Clip","duration":240,"thumbURL":"https://cdn.xhamster.com/t.jpg","sources":{"mp4":{"720p":"https://cdn.xhamster.com/720p.mp4","1080p":"https://cdn.xhamster.com/1080p.mp4"}}}};
			</script>
			</html>`)
		}
	}))
	defer srv.Close()

	// 1. XVideos
	xvRes, err := extractXVideosOrXNXX(context.Background(), srv.URL+"/xvideos/video1", nil)
	if err != nil {
		t.Fatalf("extractXVideosOrXNXX failed: %v", err)
	}
	if xvRes.BestFormat.URL != "https://cdn.xvideos.com/high_1080p.mp4" {
		t.Fatalf("unexpected XVideos BestFormat: %+v", xvRes.BestFormat)
	}

	// 2. SpankBang
	sbRes, err := extractSpankBang(context.Background(), srv.URL+"/spankbang/video2", nil)
	if err != nil {
		t.Fatalf("extractSpankBang failed: %v", err)
	}
	if sbRes.BestFormat.URL != "https://cdn.spankbang.com/1080p.mp4" {
		t.Fatalf("unexpected SpankBang BestFormat: %+v", sbRes.BestFormat)
	}

	// 3. xHamster
	xhRes, err := extractXHamster(context.Background(), srv.URL+"/xhamster/video3", nil)
	if err != nil {
		t.Fatalf("extractXHamster failed: %v", err)
	}
	if xhRes.BestFormat.URL != "https://cdn.xhamster.com/1080p.mp4" {
		t.Fatalf("unexpected xHamster BestFormat: %+v", xhRes.BestFormat)
	}
}

func encryptAES128TestSegment(plain, key []byte, seq int) []byte {
	block, _ := aes.NewCipher(key)
	iv := make([]byte, aes.BlockSize)
	binary.BigEndian.PutUint64(iv[8:], uint64(seq))
	padLen := aes.BlockSize - (len(plain) % aes.BlockSize)
	padded := append([]byte{}, plain...)
	for i := 0; i < padLen; i++ {
		padded = append(padded, byte(padLen))
	}
	out := make([]byte, len(padded))
	mode := cipher.NewCBCEncrypter(block, iv)
	mode.CryptBlocks(out, padded)
	return out
}

func TestHLSPlaylistDownload(t *testing.T) {
	aesKey := []byte("0123456789abcdef")
	seg0Plain := []byte("SEGMENT_ZERO_PAYLOAD_")
	seg1Plain := []byte("SEGMENT_ONE_PAYLOAD_END")

	var serverURL string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/master.m3u8":
			w.Header().Set("Content-Type", "application/vnd.apple.mpegurl")
			fmt.Fprintf(w, "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360\n%s/low.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1920x1080\n%s/high.m3u8\n", serverURL, serverURL)
		case "/high.m3u8":
			w.Header().Set("Content-Type", "application/vnd.apple.mpegurl")
			fmt.Fprintf(w, "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-KEY:METHOD=AES-128,URI=\"%s/key.bin\"\n#EXTINF:4.0,\nseg0.ts\n#EXTINF:4.0,\nseg1.ts\n#EXT-X-ENDLIST\n", serverURL)
		case "/key.bin":
			w.Write(aesKey)
		case "/seg0.ts":
			w.Write(encryptAES128TestSegment(seg0Plain, aesKey, 0))
		case "/seg1.ts":
			w.Write(encryptAES128TestSegment(seg1Plain, aesKey, 1))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	serverURL = srv.URL

	bus := events.NewBus()
	dl := NewDownloader(nil, bus, nil)

	tmpDir := t.TempDir()
	destPath := filepath.Join(tmpDir, "sample_hls_test.mp4")
	task := &events.Task{
		ID:          "test-hls-1",
		Name:        "sample_hls_test.mp4",
		URL:         srv.URL + "/master.m3u8",
		Destination: destPath,
		Engine:      events.EngineTypeHTTP,
		Connections: 4,
	}

	dl.downloadHLSStream(context.Background(), task)

	if task.Status != events.StatusCompleted {
		t.Fatalf("expected task status COMPLETED, got %s (error: %s)", task.Status, task.Error)
	}

	gotBytes, err := os.ReadFile(destPath)
	if err != nil {
		t.Fatalf("failed reading output file: %v", err)
	}
	wantBytes := append(append([]byte{}, seg0Plain...), seg1Plain...)
	if !bytes.Equal(gotBytes, wantBytes) {
		t.Fatalf("HLS decrypted output = %q, want %q", string(gotBytes), string(wantBytes))
	}
}

func TestPopularSiteExtractors(t *testing.T) {
	supportedURLs := []string{
		"https://www.youtube.com/watch?v=sample12345",
		"https://youtu.be/sample12345",
		"https://www.tiktok.com/@user/video/1000000001",
		"https://x.com/user/status/1000000001",
		"https://www.instagram.com/reel/Sample123/",
		"https://www.facebook.com/watch/?v=1000000001",
		"https://www.reddit.com/r/videos/comments/abc123/test/",
		"https://vimeo.com/12345678",
		"https://www.dailymotion.com/video/x8sample",
		"https://clips.twitch.tv/SampleClipSlug",
		"https://www.bilibili.com/video/BV1000000000",
		"https://www.pornhub.com/view_video.php?viewkey=ph654321",
	}
	for _, u := range supportedURLs {
		if !IsSupportedVideoSiteURL(u) {
			t.Fatalf("expected IsSupportedVideoSiteURL(%q) == true", u)
		}
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/tiktok/video":
			fmt.Fprint(w, `<html><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">
			{"__DEFAULT_SCOPE__":{"webapp.video-detail":{"itemInfo":{"itemStruct":{"id":"777","desc":"TikTok Dance","video":{"duration":15,"height":1080,"cover":"https://cdn.tiktok.com/cover.jpg","playAddr":"https://cdn.tiktok.com/play_1080p.mp4"}}}}}}
			</script></html>`)
		case "/fb/video":
			fmt.Fprint(w, `<html><title>Facebook Viral Video</title><script>
			{"playable_url":"https:\/\/cdn.fb.com\/sd_480p.mp4","playable_url_quality_hd":"https:\/\/cdn.fb.com\/hd_1080p.mp4"}
			</script></html>`)
		case "/ig/reel":
			fmt.Fprint(w, `<html><title>Instagram Reel Clip</title><script>
			{"video_url":"https:\/\/cdn.instagram.com\/reel_1080p.mp4"}
			</script></html>`)
		case "/reddit/post.json":
			fmt.Fprint(w, `[{"data":{"children":[{"data":{"title":"Reddit Clip","thumbnail":"https://b.thumbs.redditmedia.com/t.jpg","secure_media":{"reddit_video":{"fallback_url":"https://v.redd.it/xyz/DASH_1080.mp4","hls_url":"https://v.redd.it/xyz/HLSPlaylist.m3u8","height":1080,"duration":32}}}}]}}]`)
		case "/bilibili/video":
			fmt.Fprint(w, `<html><title>Bilibili Anime</title><script>window.__playinfo__ = {"data":{"durl":[{"url":"https://upos.bilivideo.com/720p.mp4","size":1048576}]}};</script></html>`)
		}
	}))
	defer srv.Close()

	// TikTok
	ttRes, err := extractTikTok(context.Background(), srv.URL+"/tiktok/video", nil)
	if err != nil || ttRes.BestFormat.URL != "https://cdn.tiktok.com/play_1080p.mp4" {
		t.Fatalf("extractTikTok failed: err=%v, res=%+v", err, ttRes)
	}

	// Facebook
	fbRes, err := extractFacebook(context.Background(), srv.URL+"/fb/video", nil)
	if err != nil || fbRes.BestFormat.URL != "https://cdn.fb.com/hd_1080p.mp4" {
		t.Fatalf("extractFacebook failed: err=%v, res=%+v", err, fbRes)
	}

	// Instagram
	igRes, err := extractInstagram(context.Background(), srv.URL+"/ig/reel", nil)
	if err != nil || igRes.BestFormat.URL != "https://cdn.instagram.com/reel_1080p.mp4" {
		t.Fatalf("extractInstagram failed: err=%v, res=%+v", err, igRes)
	}

	// Reddit
	rdRes, err := extractReddit(context.Background(), srv.URL+"/reddit/post", nil)
	if err != nil || rdRes.BestFormat.URL != "https://v.redd.it/xyz/DASH_1080.mp4" {
		t.Fatalf("extractReddit failed: err=%v, res=%+v", err, rdRes)
	}

	// Bilibili
	blRes, err := extractBilibili(context.Background(), srv.URL+"/bilibili/video", nil)
	if err != nil || blRes.BestFormat.URL != "https://upos.bilivideo.com/720p.mp4" {
		t.Fatalf("extractBilibili failed: err=%v, res=%+v", err, blRes)
	}
}
