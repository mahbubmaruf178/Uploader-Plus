package http

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"uploaderplus/pkg/logger"
)

var (
	// YouTube URL patterns (modeled after yt_dlp/extractor/youtube.py)
	reYouTubeID            = regexp.MustCompile(`(?i)(?:youtube\.com/(?:watch\?.*?\bv=|embed/|shorts/|live/|v/)|youtu\.be/)([a-zA-Z0-9_-]{11})`)
	reYouTubeInitialPlayer = regexp.MustCompile(`(?s)ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;\s*(?:var\s+|window\.|</script>)`)

	// TikTok URL patterns (modeled after yt_dlp/extractor/tiktok.py)
	reTikTokVideoID       = regexp.MustCompile(`(?i)/(?:video|photo)/(\d+)`)
	reTikTokUniversalData = regexp.MustCompile(`(?s)<script[^>]+id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>(.*?)</script>`)
	reTikTokSigiState     = regexp.MustCompile(`(?s)<script[^>]+id=["']SIGI_STATE["'][^>]*>(.*?)</script>`)

	// Twitter / X status ID (modeled after yt_dlp/extractor/twitter.py)
	reTwitterStatusID = regexp.MustCompile(`(?i)(?:twitter\.com|x\.com)/[^/]+/status/(\d+)`)

	// Instagram Reel / Post / TV (modeled after yt_dlp/extractor/instagram.py)
	reInstagramShortcode = regexp.MustCompile(`(?i)instagram\.com/(?:[^/]+/)?(?:p|reel|reels|tv)/([A-Za-z0-9_-]+)`)
	reInstagramVideoURL  = regexp.MustCompile(`(?i)["']video_url["']\s*:\s*["'](https?:[^"']+)["']`)

	// Facebook HD/SD video URLs (modeled after yt_dlp/extractor/facebook.py)
	reFacebookHD = regexp.MustCompile(`(?i)["'](?:playable_url_quality_hd|browser_native_hd_url|hd_src(?:_no_ratelimit)?)["']\s*:\s*["'](https?:[^"']+)["']`)
	reFacebookSD = regexp.MustCompile(`(?i)["'](?:playable_url|browser_native_sd_url|sd_src(?:_no_ratelimit)?)["']\s*:\s*["'](https?:[^"']+)["']`)

	// Vimeo video ID (modeled after yt_dlp/extractor/vimeo.py)
	reVimeoID = regexp.MustCompile(`(?i)vimeo\.com/(?:video/|channels/[^/]+/|groups/[^/]+/videos/)?(\d+)`)

	// Dailymotion video ID (modeled after yt_dlp/extractor/dailymotion.py)
	reDailymotionID = regexp.MustCompile(`(?i)(?:dailymotion\.com/(?:embed/)?video/|dai\.ly/)([a-zA-Z0-9]+)`)

	// Twitch Clip slug (modeled after yt_dlp/extractor/twitch.py)
	reTwitchClipSlug = regexp.MustCompile(`(?i)(?:clips\.twitch\.tv/|(?:www\.)?twitch\.tv/[^/]+/clip/)([A-Za-z0-9_-]+)`)

	// Rumble embed/video ID (modeled after yt_dlp/extractor/rumble.py)
	reRumbleEmbedID = regexp.MustCompile(`(?i)["']?video["']?\s*:\s*["'](v[a-z0-9]+)["']`)
	reRumblePageVID = regexp.MustCompile(`(?i)rumble\.com/embed/(v[a-z0-9]+)`)

	// Streamable shortcode (modeled after yt_dlp/extractor/streamable.py)
	reStreamableID = regexp.MustCompile(`(?i)streamable\.com/(?:e/|o/)?([a-zA-Z0-9]+)`)

	// RedGifs ID (modeled after yt_dlp/extractor/redgifs.py)
	reRedGifsID = regexp.MustCompile(`(?i)redgifs\.com/(?:watch|ifr)/([a-zA-Z0-9]+)`)

	// Bilibili playinfo JSON (modeled after yt_dlp/extractor/bilibili.py)
	reBilibiliPlayInfo = regexp.MustCompile(`(?s)window\.__playinfo__\s*=\s*(\{.+?\})\s*;\s*</script>`)
)

// isPopularVideoSiteHost returns true if host belongs to one of the most popular mainstream video/social platforms.
func isPopularVideoSiteHost(host string) bool {
	popularDomains := []string{
		"youtube.com", "youtu.be", "youtube-nocookie.com",
		"tiktok.com", "vm.tiktok.com", "vt.tiktok.com",
		"twitter.com", "x.com", "t.co",
		"instagram.com", "instagr.am",
		"facebook.com", "fb.watch", "fb.com",
		"reddit.com", "redd.it", "v.redd.it",
		"vimeo.com", "player.vimeo.com",
		"dailymotion.com", "dai.ly",
		"twitch.tv", "clips.twitch.tv",
		"bilibili.com", "b23.tv",
		"rumble.com",
		"streamable.com",
		"redgifs.com", "gfycat.com",
		"imgur.com",
		"vk.com", "vkvideo.ru",
		"ok.ru", "odnoklassniki.ru",
		"kick.com",
		"loom.com",
		"bitchute.com",
		"odysee.com",
	}
	for _, d := range popularDomains {
		if host == d || strings.HasSuffix(host, "."+d) {
			return true
		}
	}
	return false
}

// ---------------------------------------------------------------------------
// 1. YOUTUBE EXTRACTOR (Modeled after yt_dlp/extractor/youtube.py)
// ---------------------------------------------------------------------------

type ytPlayerResponse struct {
	VideoDetails struct {
		VideoID          string `json:"videoId"`
		Title            string `json:"title"`
		LengthSeconds    string `json:"lengthSeconds"`
		Author           string `json:"author"`
		ShortDescription string `json:"shortDescription"`
		Thumbnail        struct {
			Thumbnails []struct {
				URL    string `json:"url"`
				Width  int    `json:"width"`
				Height int    `json:"height"`
			} `json:"thumbnails"`
		} `json:"thumbnail"`
	} `json:"videoDetails"`
	StreamingData struct {
		HLSManifestURL  string     `json:"hlsManifestUrl"`
		Formats         []ytFormat `json:"formats"`
		AdaptiveFormats []ytFormat `json:"adaptiveFormats"`
	} `json:"streamingData"`
}

type ytFormat struct {
	Itag          int    `json:"itag"`
	URL           string `json:"url"`
	MimeType      string `json:"mimeType"`
	QualityLabel  string `json:"qualityLabel"`
	Width         int    `json:"width"`
	Height        int    `json:"height"`
	ContentLength string `json:"contentLength"`
	AudioQuality  string `json:"audioQuality"`
}

func extractYouTube(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	videoID := ""
	if m := reYouTubeID.FindStringSubmatch(rawURL); len(m) == 2 {
		videoID = m[1]
	} else if u, err := url.Parse(rawURL); err == nil {
		videoID = u.Query().Get("v")
	}
	if videoID == "" {
		return nil, fmt.Errorf("could not extract YouTube video ID from %s", rawURL)
	}

	var formats []ExtractedFormat
	seenURLs := make(map[string]bool)
	var title, thumb, author string
	var duration int

	// Try YouTube InnerTube Player API clients (IOS & ANDROID return direct pre-signed MP4 + HLS URLs without ciphering)
	type innerTubeClientSpec struct {
		Name        string
		Version     string
		UserAgent   string
		DeviceMake  string
		DeviceModel string
		OSName      string
		OSVersion   string
		SDKVersion  int
	}

	clients := []innerTubeClientSpec{
		{
			Name:        "IOS",
			Version:     "19.29.1",
			UserAgent:   "com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)",
			DeviceMake:  "Apple",
			DeviceModel: "iPhone16,2",
			OSName:      "iPhone",
			OSVersion:   "17.5.1.21F90",
		},
		{
			Name:       "ANDROID",
			Version:    "19.29.37",
			UserAgent:  "com.google.android.youtube/19.29.37 (Linux; U; Android 14) gzip",
			OSName:     "Android",
			OSVersion:  "14",
			SDKVersion: 34,
		},
	}

	httpClient := &http.Client{}
	for _, spec := range clients {
		clientCtx := map[string]any{
			"clientName":    spec.Name,
			"clientVersion": spec.Version,
			"hl":            "en",
			"gl":            "US",
		}
		if spec.DeviceMake != "" {
			clientCtx["deviceMake"] = spec.DeviceMake
			clientCtx["deviceModel"] = spec.DeviceModel
		}
		if spec.OSName != "" {
			clientCtx["osName"] = spec.OSName
			clientCtx["osVersion"] = spec.OSVersion
		}
		if spec.SDKVersion > 0 {
			clientCtx["androidSdkVersion"] = spec.SDKVersion
		}

		payload := map[string]any{
			"videoId": videoID,
			"context": map[string]any{
				"client": clientCtx,
			},
			"contentCheckOk": true,
			"racyCheckOk":    true,
		}
		bodyBytes, _ := json.Marshal(payload)

		apiURL := "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, apiURL, bytes.NewReader(bodyBytes))
		if err != nil {
			logger.Errorf("[Downloader] extractYouTube: http.NewRequestWithContext failed: %v", err)
			continue
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("User-Agent", spec.UserAgent)
		req.Header.Set("X-YouTube-Client-Name", spec.Name)
		req.Header.Set("X-YouTube-Client-Version", spec.Version)

		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[Downloader] extractYouTube: httpClient.Do failed: %v", err)
			continue
		}
		respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
		resp.Body.Close()

		var pr ytPlayerResponse
		if json.Unmarshal(respBytes, &pr) == nil {
			collectYouTubePlayerFormats(&pr, spec.UserAgent, &title, &thumb, &author, &duration, &formats, seenURLs)
		}
	}

	// Also parse standard watch webpage ytInitialPlayerResponse as fallback
	if len(formats) == 0 {
		watchURL := "https://www.youtube.com/watch?v=" + videoID
		if pageHTML, err := fetchSimpleWebpage(ctx, watchURL, customHeaders); err == nil {
			if m := reYouTubeInitialPlayer.FindStringSubmatch(pageHTML); len(m) == 2 {
				var pr ytPlayerResponse
				if json.Unmarshal([]byte(m[1]), &pr) == nil {
					collectYouTubePlayerFormats(&pr, DefaultUserAgent, &title, &thumb, &author, &duration, &formats, seenURLs)
				}
			}
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no direct YouTube streams extracted for %s", videoID)
	}

	if title == "" {
		title = "youtube_" + videoID
	}
	title = cleanVideoTitle(title)
	sortExtractedFormats(formats)
	best := formats[0]
	best.IsDefault = true

	return &VideoExtractResult{
		Extractor:  "YouTube",
		VideoID:    videoID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		Thumbnail:  thumb,
		Duration:   duration,
		Uploader:   author,
		WebpageURL: "https://www.youtube.com/watch?v=" + videoID,
		BestFormat: best,
		Formats:    formats,
	}, nil
}

func collectYouTubePlayerFormats(
	pr *ytPlayerResponse,
	userAgent string,
	title, thumb, author *string,
	duration *int,
	formats *[]ExtractedFormat,
	seenURLs map[string]bool,
) {
	if pr.VideoDetails.Title != "" && *title == "" {
		*title = pr.VideoDetails.Title
	}
	if pr.VideoDetails.Author != "" && *author == "" {
		*author = pr.VideoDetails.Author
	}
	if dur, err := strconv.Atoi(pr.VideoDetails.LengthSeconds); err == nil && dur > 0 && *duration == 0 {
		*duration = dur
	}
	if len(pr.VideoDetails.Thumbnail.Thumbnails) > 0 && *thumb == "" {
		*thumb = pr.VideoDetails.Thumbnail.Thumbnails[len(pr.VideoDetails.Thumbnail.Thumbnails)-1].URL
	}

	hdrs := map[string]string{
		"User-Agent": userAgent,
	}

	// 1. Progressive muxed video+audio formats (e.g. itag 18 360p, itag 22 720p, itag 37 1080p)
	for _, f := range pr.StreamingData.Formats {
		if f.URL == "" || seenURLs[f.URL] {
			continue
		}
		seenURLs[f.URL] = true
		size, _ := strconv.ParseInt(f.ContentLength, 10, 64)
		qLabel := f.QualityLabel
		if qLabel == "" && f.Height > 0 {
			qLabel = fmt.Sprintf("%dp", f.Height)
		}
		*formats = append(*formats, ExtractedFormat{
			FormatID: fmt.Sprintf("itag-%d", f.Itag),
			URL:      f.URL,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  qLabel,
			Height:   f.Height,
			Width:    f.Width,
			Filesize: size,
			Headers:  hdrs,
		})
	}

	// 2. HLS Master Manifest (contains muxed 1080p/720p/480p variants on iOS client)
	if hlsURL := strings.TrimSpace(pr.StreamingData.HLSManifestURL); hlsURL != "" && !seenURLs[hlsURL] {
		seenURLs[hlsURL] = true
		*formats = append(*formats, ExtractedFormat{
			FormatID: "hls-master",
			URL:      hlsURL,
			Ext:      "mp4",
			Protocol: "m3u8_native",
			Quality:  "1080p (HLS)",
			Height:   1080,
			Headers:  hdrs,
		})
	}

	// 3. Adaptive MP4 streams only as a fallback when no muxed progressive/HLS stream was found
	// (adaptive YouTube streams are video-only without an audio track).
	if len(*formats) == 0 {
		for _, f := range pr.StreamingData.AdaptiveFormats {
			if f.URL == "" || seenURLs[f.URL] || !strings.Contains(f.MimeType, "video/mp4") {
				continue
			}
			seenURLs[f.URL] = true
			size, _ := strconv.ParseInt(f.ContentLength, 10, 64)
			qLabel := f.QualityLabel
			if qLabel == "" && f.Height > 0 {
				qLabel = fmt.Sprintf("%dp", f.Height)
			}
			*formats = append(*formats, ExtractedFormat{
				FormatID: fmt.Sprintf("adaptive-%d", f.Itag),
				URL:      f.URL,
				Ext:      "mp4",
				Protocol: "https",
				Quality:  qLabel + " (Video)",
				Height:   f.Height,
				Width:    f.Width,
				Filesize: size,
				Headers:  hdrs,
			})
		}
	}
}

// ---------------------------------------------------------------------------
// 2. TIKTOK EXTRACTOR (Modeled after yt_dlp/extractor/tiktok.py)
// ---------------------------------------------------------------------------

func extractTikTok(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	pageHTML, finalURL, cookiesStr, err := fetchWebpageWithCookies(ctx, rawURL, customHeaders)
	if err == nil && pageHTML != "" {
		hdrs := map[string]string{
			"Referer": "https://www.tiktok.com/",
		}
		if cookiesStr != "" {
			hdrs["Cookie"] = cookiesStr
		}
		for k, v := range customHeaders {
			hdrs[k] = v
		}

		// Check __UNIVERSAL_DATA_FOR_REHYDRATION__ JSON
		if m := reTikTokUniversalData.FindStringSubmatch(pageHTML); len(m) == 2 {
			var root map[string]any
			if json.Unmarshal([]byte(m[1]), &root) == nil {
				if defScope, ok := root["__DEFAULT_SCOPE__"].(map[string]any); ok {
					if detail, ok := defScope["webapp.video-detail"].(map[string]any); ok {
						if itemInfo, ok := detail["itemInfo"].(map[string]any); ok {
							if itemStruct, ok := itemInfo["itemStruct"].(map[string]any); ok {
								if res := parseTikTokItemStruct(itemStruct, finalURL, hdrs); res != nil {
									return res, nil
								}
							}
						}
					}
				}
			}
		}

		// Check SIGI_STATE JSON
		if m := reTikTokSigiState.FindStringSubmatch(pageHTML); len(m) == 2 {
			var root struct {
				ItemModule map[string]map[string]any `json:"ItemModule"`
			}
			if json.Unmarshal([]byte(m[1]), &root) == nil {
				for _, itemStruct := range root.ItemModule {
					if res := parseTikTokItemStruct(itemStruct, finalURL, hdrs); res != nil {
						return res, nil
					}
				}
			}
		}
	}

	// Fallback: public TikWM API for watermark-free HD stream resolution
	apiURL := "https://www.tikwm.com/api/?hd=1&url=" + url.QueryEscape(rawURL)
	if apiBody, fErr := fetchSimpleWebpage(ctx, apiURL, nil); fErr == nil {
		var tikwm struct {
			Code int `json:"code"`
			Data struct {
				ID       string `json:"id"`
				Title    string `json:"title"`
				Cover    string `json:"cover"`
				Duration int    `json:"duration"`
				HDPlay   string `json:"hdplay"`
				Play     string `json:"play"`
				WMPlay   string `json:"wmplay"`
			} `json:"data"`
		}
		if json.Unmarshal([]byte(apiBody), &tikwm) == nil && tikwm.Code == 0 {
			var formats []ExtractedFormat
			if tikwm.Data.HDPlay != "" {
				formats = append(formats, ExtractedFormat{
					FormatID: "hd-nowm",
					URL:      tikwm.Data.HDPlay,
					Ext:      "mp4",
					Protocol: "https",
					Quality:  "1080p (No Watermark)",
					Height:   1080,
				})
			}
			if tikwm.Data.Play != "" {
				formats = append(formats, ExtractedFormat{
					FormatID: "sd-nowm",
					URL:      tikwm.Data.Play,
					Ext:      "mp4",
					Protocol: "https",
					Quality:  "720p (No Watermark)",
					Height:   720,
				})
			}
			if len(formats) > 0 {
				title := cleanVideoTitle(tikwm.Data.Title)
				if title == "" {
					title = "tiktok_" + tikwm.Data.ID
				}
				return &VideoExtractResult{
					Extractor:  "TikTok",
					VideoID:    tikwm.Data.ID,
					Title:      title,
					Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
					Thumbnail:  tikwm.Data.Cover,
					Duration:   tikwm.Data.Duration,
					WebpageURL: rawURL,
					BestFormat: formats[0],
					Formats:    formats,
				}, nil
			}
		}
	}

	return nil, fmt.Errorf("could not extract TikTok video stream")
}

func parseTikTokItemStruct(item map[string]any, pageURL string, hdrs map[string]string) *VideoExtractResult {
	id, _ := item["id"].(string)
	desc, _ := item["desc"].(string)
	videoMap, ok := item["video"].(map[string]any)
	if !ok {
		return nil
	}

	duration := parseAnyInt(videoMap["duration"])
	height := parseAnyInt(videoMap["height"])
	if height == 0 {
		height = 1080
	}
	cover, _ := videoMap["cover"].(string)

	var formats []ExtractedFormat
	seen := make(map[string]bool)

	addAddr := func(addr string, idLabel, qLabel string, h int) {
		addr = strings.TrimSpace(addr)
		if addr == "" || !strings.HasPrefix(addr, "http") || seen[addr] {
			return
		}
		seen[addr] = true
		formats = append(formats, ExtractedFormat{
			FormatID: idLabel,
			URL:      addr,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  qLabel,
			Height:   h,
			Headers:  hdrs,
		})
	}

	if playAddr, ok := videoMap["playAddr"].(string); ok {
		addAddr(playAddr, "play-addr", fmt.Sprintf("%dp", height), height)
	}
	if dlAddr, ok := videoMap["downloadAddr"].(string); ok {
		addAddr(dlAddr, "download-addr", fmt.Sprintf("%dp (Download)", height), height)
	}
	if bitrateInfo, ok := videoMap["bitrateInfo"].([]any); ok {
		for i, bi := range bitrateInfo {
			bm, ok := bi.(map[string]any)
			if !ok {
				continue
			}
			gearName, _ := bm["GearName"].(string)
			playAddrObj, _ := bm["PlayAddr"].(map[string]any)
			if urlList, ok := playAddrObj["UrlList"].([]any); ok && len(urlList) > 0 {
				if uStr, ok := urlList[0].(string); ok {
					h := height
					if strings.Contains(gearName, "1080") {
						h = 1080
					} else if strings.Contains(gearName, "720") {
						h = 720
					} else if strings.Contains(gearName, "540") {
						h = 540
					}
					addAddr(uStr, fmt.Sprintf("gear-%d", i), fmt.Sprintf("%dp", h), h)
				}
			}
		}
	}

	if len(formats) == 0 {
		return nil
	}

	sortExtractedFormats(formats)
	title := cleanVideoTitle(desc)
	if title == "" {
		title = "tiktok_" + id
	}
	return &VideoExtractResult{
		Extractor:  "TikTok",
		VideoID:    id,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		Thumbnail:  cover,
		Duration:   duration,
		WebpageURL: pageURL,
		BestFormat: formats[0],
		Formats:    formats,
	}
}

// ---------------------------------------------------------------------------
// 3. TWITTER / X EXTRACTOR (Modeled after yt_dlp/extractor/twitter.py)
// ---------------------------------------------------------------------------

func computeTwitterSyndicationToken(idStr string) string {
	idFloat, err := strconv.ParseFloat(idStr, 64)
	if err != nil || idFloat == 0 {
		return "0"
	}
	val := (idFloat / 1e15) * math.Pi
	s := strconv.FormatFloat(val, 'f', 16, 64)
	s = strings.ReplaceAll(s, "0", "")
	s = strings.ReplaceAll(s, ".", "")
	return s
}

func extractTwitter(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	m := reTwitterStatusID.FindStringSubmatch(rawURL)
	if len(m) < 2 {
		return nil, fmt.Errorf("invalid Twitter/X status URL: %s", rawURL)
	}
	statusID := m[1]

	var formats []ExtractedFormat
	var title, thumb string
	var duration int

	// 1. Try Twitter Syndication JSON endpoint (modeled after yt-dlp TwitterIE)
	token := computeTwitterSyndicationToken(statusID)
	syndURL := fmt.Sprintf("https://cdn.syndication.twimg.com/tweet-result?id=%s&token=%s&lang=en", statusID, token)
	if syndJSON, err := fetchSimpleWebpage(ctx, syndURL, customHeaders); err == nil {
		var tweet struct {
			Text         string `json:"text"`
			MediaDetails []struct {
				Type          string `json:"type"`
				MediaURLHTTPS string `json:"media_url_https"`
				VideoInfo     struct {
					DurationMillis int `json:"duration_millis"`
					Variants       []struct {
						Bitrate     int    `json:"bitrate"`
						ContentType string `json:"content_type"`
						URL         string `json:"url"`
					} `json:"variants"`
				} `json:"video_info"`
			} `json:"mediaDetails"`
		}
		if json.Unmarshal([]byte(syndJSON), &tweet) == nil {
			title = cleanVideoTitle(tweet.Text)
			for _, md := range tweet.MediaDetails {
				if thumb == "" && md.MediaURLHTTPS != "" {
					thumb = md.MediaURLHTTPS
				}
				if md.VideoInfo.DurationMillis > 0 {
					duration = md.VideoInfo.DurationMillis / 1000
				}
				for _, v := range md.VideoInfo.Variants {
					if v.URL == "" {
						continue
					}
					if strings.Contains(v.ContentType, "mp4") {
						h := inferHeightFromURL(v.URL)
						if h == 0 {
							h = 720
						}
						formats = append(formats, ExtractedFormat{
							FormatID: fmt.Sprintf("mp4-%d", v.Bitrate/1000),
							URL:      v.URL,
							Ext:      "mp4",
							Protocol: "https",
							Quality:  fmt.Sprintf("%dp", h),
							Height:   h,
						})
					} else if strings.Contains(v.ContentType, "mpegURL") || strings.Contains(v.URL, ".m3u8") {
						formats = append(formats, ExtractedFormat{
							FormatID: "hls-master",
							URL:      v.URL,
							Ext:      "mp4",
							Protocol: "m3u8_native",
							Quality:  "HLS",
							Height:   720,
						})
					}
				}
			}
		}
	}

	// 2. Fallback: api.vxtwitter.com JSON endpoint
	if len(formats) == 0 {
		vxURL := fmt.Sprintf("https://api.vxtwitter.com/Twitter/status/%s", statusID)
		if vxJSON, err := fetchSimpleWebpage(ctx, vxURL, nil); err == nil {
			var vx struct {
				Text          string `json:"text"`
				MediaExtended []struct {
					Type           string `json:"type"`
					URL            string `json:"url"`
					ThumbnailURL   string `json:"thumbnail_url"`
					DurationMillis int    `json:"duration_millis"`
					Size           struct {
						Width  int `json:"width"`
						Height int `json:"height"`
					} `json:"size"`
				} `json:"media_extended"`
			}
			if json.Unmarshal([]byte(vxJSON), &vx) == nil {
				if title == "" {
					title = cleanVideoTitle(vx.Text)
				}
				for i, me := range vx.MediaExtended {
					if (me.Type == "video" || me.Type == "gif") && me.URL != "" {
						if thumb == "" {
							thumb = me.ThumbnailURL
						}
						if duration == 0 && me.DurationMillis > 0 {
							duration = me.DurationMillis / 1000
						}
						h := me.Size.Height
						if h == 0 {
							h = inferHeightFromURL(me.URL)
						}
						if h == 0 {
							h = 720
						}
						formats = append(formats, ExtractedFormat{
							FormatID: fmt.Sprintf("mp4-%d", i),
							URL:      me.URL,
							Ext:      "mp4",
							Protocol: "https",
							Quality:  fmt.Sprintf("%dp", h),
							Height:   h,
						})
					}
				}
			}
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no video streams found in Tweet %s", statusID)
	}

	if title == "" {
		title = "twitter_" + statusID
	}
	sortExtractedFormats(formats)
	best := formats[0]
	return &VideoExtractResult{
		Extractor:  "Twitter/X",
		VideoID:    statusID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		Thumbnail:  thumb,
		Duration:   duration,
		WebpageURL: rawURL,
		BestFormat: best,
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 4. INSTAGRAM & FACEBOOK EXTRACTOR (Modeled after instagram.py & facebook.py)
// ---------------------------------------------------------------------------

func extractInstagram(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	shortcode := ""
	if m := reInstagramShortcode.FindStringSubmatch(rawURL); len(m) == 2 {
		shortcode = m[1]
	}

	var formats []ExtractedFormat
	seen := make(map[string]bool)
	var title, thumb string

	urlsToTry := []string{rawURL}
	if shortcode != "" {
		urlsToTry = append([]string{fmt.Sprintf("https://www.instagram.com/p/%s/embed/captioned/", shortcode)}, urlsToTry...)
	}

	for _, u := range urlsToTry {
		pageHTML, err := fetchSimpleWebpage(ctx, u, customHeaders)
		if err != nil || pageHTML == "" {
			continue
		}
		if title == "" {
			title = cleanVideoTitle(extractPageTitle(pageHTML))
		}
		if thumb == "" {
			if m := reOGImage.FindStringSubmatch(pageHTML); len(m) == 2 {
				thumb = html.UnescapeString(m[1])
			}
		}
		for _, m := range reInstagramVideoURL.FindAllStringSubmatch(pageHTML, -1) {
			if len(m) == 2 {
				vURL := unescapeJSONStringURL(m[1])
				if vURL != "" && !seen[vURL] {
					seen[vURL] = true
					formats = append(formats, ExtractedFormat{
						FormatID: fmt.Sprintf("mp4-%d", len(formats)),
						URL:      vURL,
						Ext:      "mp4",
						Protocol: "https",
						Quality:  "1080p",
						Height:   1080,
						Headers:  map[string]string{"Referer": "https://www.instagram.com/"},
					})
				}
			}
		}
		if len(formats) > 0 {
			break
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Instagram video streams found")
	}
	if title == "" {
		title = "instagram_" + shortcode
	}
	return &VideoExtractResult{
		Extractor:  "Instagram",
		VideoID:    shortcode,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, "1080p", "mp4"),
		Thumbnail:  thumb,
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

func extractFacebook(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	hdrs := map[string]string{
		"Accept":          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
		"Accept-Language": "en-US,en;q=0.9",
		"Sec-Fetch-Mode":  "navigate",
	}
	for k, v := range customHeaders {
		hdrs[k] = v
	}

	pageHTML, err := fetchSimpleWebpage(ctx, rawURL, hdrs)
	if err != nil {
		logger.Errorf("[Downloader] extractFacebook: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	title := cleanVideoTitle(extractPageTitle(pageHTML))
	var formats []ExtractedFormat
	seen := make(map[string]bool)

	for _, m := range reFacebookHD.FindAllStringSubmatch(pageHTML, -1) {
		if len(m) == 2 {
			u := unescapeJSONStringURL(m[1])
			if u != "" && !seen[u] {
				seen[u] = true
				formats = append(formats, ExtractedFormat{
					FormatID: "hd",
					URL:      u,
					Ext:      "mp4",
					Protocol: "https",
					Quality:  "1080p (HD)",
					Height:   1080,
				})
			}
		}
	}
	for _, m := range reFacebookSD.FindAllStringSubmatch(pageHTML, -1) {
		if len(m) == 2 {
			u := unescapeJSONStringURL(m[1])
			if u != "" && !seen[u] {
				seen[u] = true
				formats = append(formats, ExtractedFormat{
					FormatID: "sd",
					URL:      u,
					Ext:      "mp4",
					Protocol: "https",
					Quality:  "480p (SD)",
					Height:   480,
				})
			}
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Facebook video streams found")
	}
	sortExtractedFormats(formats)
	if title == "" {
		title = "facebook_video"
	}
	return &VideoExtractResult{
		Extractor:  "Facebook",
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 5. REDDIT EXTRACTOR (Modeled after yt_dlp/extractor/reddit.py)
// ---------------------------------------------------------------------------

func extractReddit(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	u, err := url.Parse(rawURL)
	if err != nil {
		logger.Errorf("[Downloader] extractReddit: url.Parse failed: %v", err)
		return nil, err
	}

	var formats []ExtractedFormat
	var title, thumb string
	var duration int

	// If v.redd.it/<id> direct link, construct DASH/HLS URLs directly or follow redirect
	if strings.EqualFold(u.Hostname(), "v.redd.it") {
		vidID := strings.Trim(u.Path, "/")
		if vidID != "" && !strings.Contains(vidID, "/") {
			for _, h := range []int{1080, 720, 480, 360} {
				formats = append(formats, ExtractedFormat{
					FormatID: fmt.Sprintf("mp4-%dp", h),
					URL:      fmt.Sprintf("https://v.redd.it/%s/DASH_%d.mp4", vidID, h),
					Ext:      "mp4",
					Protocol: "https",
					Quality:  fmt.Sprintf("%dp", h),
					Height:   h,
				})
			}
			formats = append(formats, ExtractedFormat{
				FormatID: "hls-master",
				URL:      fmt.Sprintf("https://v.redd.it/%s/HLSPlaylist.m3u8", vidID),
				Ext:      "mp4",
				Protocol: "m3u8_native",
				Quality:  "1080p (HLS+Audio)",
				Height:   1080,
			})
			return &VideoExtractResult{
				Extractor:  "Reddit",
				VideoID:    vidID,
				Title:      "reddit_" + vidID,
				Filename:   fmt.Sprintf("reddit_%s.mp4", vidID),
				WebpageURL: rawURL,
				BestFormat: formats[0],
				Formats:    formats,
			}, nil
		}
	}

	jsonURL := strings.TrimSuffix(u.Scheme+"://"+u.Host+u.Path, "/") + ".json"
	body, err := fetchSimpleWebpage(ctx, jsonURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractReddit: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	var listings []struct {
		Data struct {
			Children []struct {
				Data struct {
					Title       string `json:"title"`
					Thumbnail   string `json:"thumbnail"`
					URL         string `json:"url_overridden_by_dest"`
					SecureMedia struct {
						RedditVideo struct {
							FallbackURL string `json:"fallback_url"`
							HLSURL      string `json:"hls_url"`
							Height      int    `json:"height"`
							Duration    int    `json:"duration"`
						} `json:"reddit_video"`
					} `json:"secure_media"`
				} `json:"data"`
			} `json:"children"`
		} `json:"data"`
	}

	if json.Unmarshal([]byte(body), &listings) == nil && len(listings) > 0 && len(listings[0].Data.Children) > 0 {
		post := listings[0].Data.Children[0].Data
		title = cleanVideoTitle(post.Title)
		if strings.HasPrefix(post.Thumbnail, "http") {
			thumb = post.Thumbnail
		}
		rv := post.SecureMedia.RedditVideo
		duration = rv.Duration
		if rv.FallbackURL != "" {
			h := rv.Height
			if h == 0 {
				h = inferHeightFromURL(rv.FallbackURL)
			}
			if h == 0 {
				h = 720
			}
			formats = append(formats, ExtractedFormat{
				FormatID: fmt.Sprintf("mp4-%dp", h),
				URL:      html.UnescapeString(rv.FallbackURL),
				Ext:      "mp4",
				Protocol: "https",
				Quality:  fmt.Sprintf("%dp", h),
				Height:   h,
			})
		}
		if rv.HLSURL != "" {
			formats = append(formats, ExtractedFormat{
				FormatID: "hls-audio",
				URL:      html.UnescapeString(rv.HLSURL),
				Ext:      "mp4",
				Protocol: "m3u8_native",
				Quality:  "HLS (With Audio)",
				Height:   rv.Height,
			})
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Reddit video stream found")
	}
	sortExtractedFormats(formats)
	if title == "" {
		title = "reddit_video"
	}
	return &VideoExtractResult{
		Extractor:  "Reddit",
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		Thumbnail:  thumb,
		Duration:   duration,
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 6. VIMEO & DAILYMOTION EXTRACTORS (Modeled after vimeo.py & dailymotion.py)
// ---------------------------------------------------------------------------

func extractVimeo(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	m := reVimeoID.FindStringSubmatch(rawURL)
	if len(m) < 2 {
		return nil, fmt.Errorf("invalid Vimeo URL: %s", rawURL)
	}
	vidID := m[1]
	cfgURL := fmt.Sprintf("https://player.vimeo.com/video/%s/config", vidID)
	body, err := fetchSimpleWebpage(ctx, cfgURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractVimeo: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	var cfg struct {
		Video struct {
			Title    string            `json:"title"`
			Duration int               `json:"duration"`
			Thumbs   map[string]string `json:"thumbs"`
		} `json:"video"`
		Request struct {
			Files struct {
				Progressive []struct {
					Quality string `json:"quality"`
					Height  int    `json:"height"`
					Width   int    `json:"width"`
					URL     string `json:"url"`
				} `json:"progressive"`
				HLS struct {
					CDNs map[string]struct {
						URL string `json:"url"`
					} `json:"cdns"`
				} `json:"hls"`
			} `json:"files"`
		} `json:"request"`
	}

	if err := json.Unmarshal([]byte(body), &cfg); err != nil {
		logger.Errorf("[Downloader] extractVimeo: json.Unmarshal failed: %v", err)
		return nil, err
	}

	var formats []ExtractedFormat
	for _, p := range cfg.Request.Files.Progressive {
		if p.URL == "" {
			continue
		}
		qLabel := p.Quality
		if qLabel == "" && p.Height > 0 {
			qLabel = fmt.Sprintf("%dp", p.Height)
		}
		formats = append(formats, ExtractedFormat{
			FormatID: "mp4-" + qLabel,
			URL:      p.URL,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  qLabel,
			Height:   p.Height,
			Width:    p.Width,
		})
	}
	for cdnName, cdn := range cfg.Request.Files.HLS.CDNs {
		if cdn.URL != "" {
			formats = append(formats, ExtractedFormat{
				FormatID: "hls-" + cdnName,
				URL:      cdn.URL,
				Ext:      "mp4",
				Protocol: "m3u8_native",
				Quality:  "1080p (HLS)",
				Height:   1080,
			})
			break
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Vimeo streams found for %s", vidID)
	}

	sortExtractedFormats(formats)
	title := cleanVideoTitle(cfg.Video.Title)
	if title == "" {
		title = "vimeo_" + vidID
	}
	thumb := ""
	for _, tURL := range cfg.Video.Thumbs {
		thumb = tURL
		break
	}

	return &VideoExtractResult{
		Extractor:  "Vimeo",
		VideoID:    vidID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		Thumbnail:  thumb,
		Duration:   cfg.Video.Duration,
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

func extractDailymotion(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	m := reDailymotionID.FindStringSubmatch(rawURL)
	if len(m) < 2 {
		return nil, fmt.Errorf("invalid Dailymotion URL: %s", rawURL)
	}
	vidID := m[1]
	metaURL := fmt.Sprintf("https://www.dailymotion.com/player/metadata/video/%s", vidID)
	body, err := fetchSimpleWebpage(ctx, metaURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractDailymotion: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	var meta struct {
		Title     string            `json:"title"`
		Duration  int               `json:"duration"`
		Posters   map[string]string `json:"posters"`
		Qualities map[string][]struct {
			Type string `json:"type"`
			URL  string `json:"url"`
		} `json:"qualities"`
	}
	if err := json.Unmarshal([]byte(body), &meta); err != nil {
		logger.Errorf("[Downloader] extractDailymotion: json.Unmarshal failed: %v", err)
		return nil, err
	}

	var formats []ExtractedFormat
	for qKey, list := range meta.Qualities {
		h := parseQualityHeight(qKey)
		if h == 0 {
			h = 1080
		}
		for _, item := range list {
			if item.URL == "" {
				continue
			}
			isHLS := strings.Contains(item.Type, "mpegURL") || strings.Contains(item.URL, ".m3u8")
			proto := "https"
			qLabel := fmt.Sprintf("%dp", h)
			if isHLS {
				proto = "m3u8_native"
				if qKey == "auto" {
					qLabel = "1080p (Auto HLS)"
				} else {
					qLabel = fmt.Sprintf("%dp (HLS)", h)
				}
			}
			formats = append(formats, ExtractedFormat{
				FormatID: fmt.Sprintf("%s-%s", proto, qKey),
				URL:      item.URL,
				Ext:      "mp4",
				Protocol: proto,
				Quality:  qLabel,
				Height:   h,
			})
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Dailymotion streams found for %s", vidID)
	}

	sortExtractedFormats(formats)
	title := cleanVideoTitle(meta.Title)
	if title == "" {
		title = "dailymotion_" + vidID
	}
	thumb := ""
	for _, pURL := range meta.Posters {
		thumb = pURL
		break
	}

	return &VideoExtractResult{
		Extractor:  "Dailymotion",
		VideoID:    vidID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		Thumbnail:  thumb,
		Duration:   meta.Duration,
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 7. TWITCH, RUMBLE, STREAMABLE, REDGIFS & BILIBILI EXTRACTORS
// ---------------------------------------------------------------------------

func extractTwitch(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	m := reTwitchClipSlug.FindStringSubmatch(rawURL)
	if len(m) < 2 {
		return extractGenericAdultVideo(ctx, rawURL, customHeaders)
	}
	slug := m[1]

	gqlPayload := map[string]any{
		"operationName": "VideoAccessToken_Clip",
		"variables": map[string]any{
			"slug": slug,
		},
		"extensions": map[string]any{
			"persistedQuery": map[string]any{
				"version":    1,
				"sha256Hash": "36b89d2507fce29e5ca551df756d27c1cfe079e2609642b4390aa4c35796eb11",
			},
		},
	}
	bodyBytes, _ := json.Marshal(gqlPayload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://gql.twitch.tv/gql", bytes.NewReader(bodyBytes))
	if err != nil {
		logger.Errorf("[Downloader] extractTwitch: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	req.Header.Set("Client-ID", "kimne78kx3ncx6brgo4mv6wki5h1ko")
	req.Header.Set("Content-Type", "application/json")

	resp, err := (&http.Client{}).Do(req)
	if err != nil {
		logger.Errorf("[Downloader] extractTwitch: (&http.Client{}).Do failed: %v", err)
		return nil, err
	}
	respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 2*1024*1024))
	resp.Body.Close()

	var gqlResp struct {
		Data struct {
			Clip struct {
				PlaybackAccessToken struct {
					Signature string `json:"signature"`
					Value     string `json:"value"`
				} `json:"playbackAccessToken"`
				VideoQualities []struct {
					Quality   string  `json:"quality"`
					FrameRate float64 `json:"frameRate"`
					SourceURL string  `json:"sourceURL"`
				} `json:"videoQualities"`
			} `json:"clip"`
		} `json:"data"`
	}
	if err := json.Unmarshal(respBytes, &gqlResp); err != nil {
		logger.Errorf("[Downloader] extractTwitch: json.Unmarshal failed: %v", err)
		return nil, err
	}

	var formats []ExtractedFormat
	sig := gqlResp.Data.Clip.PlaybackAccessToken.Signature
	tok := gqlResp.Data.Clip.PlaybackAccessToken.Value
	for _, vq := range gqlResp.Data.Clip.VideoQualities {
		if vq.SourceURL == "" {
			continue
		}
		signedURL := fmt.Sprintf("%s?sig=%s&token=%s", vq.SourceURL, url.QueryEscape(sig), url.QueryEscape(tok))
		h := parseQualityHeight(vq.Quality)
		formats = append(formats, ExtractedFormat{
			FormatID: fmt.Sprintf("mp4-%s", vq.Quality),
			URL:      signedURL,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  fmt.Sprintf("%dp", h),
			Height:   h,
		})
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Twitch clip streams found for %s", slug)
	}
	sortExtractedFormats(formats)
	return &VideoExtractResult{
		Extractor:  "Twitch",
		VideoID:    slug,
		Title:      "twitch_clip_" + slug,
		Filename:   sanitizeVideoFilename("twitch_clip_"+slug, formats[0].Quality, "mp4"),
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

func extractRumble(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	embedID := ""
	if m := reRumblePageVID.FindStringSubmatch(rawURL); len(m) == 2 {
		embedID = m[1]
	} else {
		pageHTML, err := fetchSimpleWebpage(ctx, rawURL, customHeaders)
		if err != nil {
			logger.Errorf("[Downloader] extractRumble: fetchSimpleWebpage failed: %v", err)
			return nil, err
		}
		if m := reRumbleEmbedID.FindStringSubmatch(pageHTML); len(m) == 2 {
			embedID = m[1]
		}
	}
	if embedID == "" {
		return nil, fmt.Errorf("could not find Rumble video embed ID")
	}

	apiURL := fmt.Sprintf("https://rumble.com/embedJS/u3/?request=video&ver=2&v=%s", embedID)
	body, err := fetchSimpleWebpage(ctx, apiURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractRumble: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	var data struct {
		Title    string `json:"title"`
		Duration int    `json:"duration"`
		I        string `json:"i"`
		UA       struct {
			MP4 map[string]struct {
				URL string `json:"url"`
			} `json:"mp4"`
			HLS map[string]struct {
				URL string `json:"url"`
			} `json:"hls"`
		} `json:"ua"`
	}
	if err := json.Unmarshal([]byte(body), &data); err != nil {
		logger.Errorf("[Downloader] extractRumble: json.Unmarshal failed: %v", err)
		return nil, err
	}

	var formats []ExtractedFormat
	for qKey, item := range data.UA.MP4 {
		if item.URL == "" {
			continue
		}
		h := parseQualityHeight(qKey)
		formats = append(formats, ExtractedFormat{
			FormatID: "mp4-" + qKey,
			URL:      item.URL,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  fmt.Sprintf("%dp", h),
			Height:   h,
		})
	}
	for qKey, item := range data.UA.HLS {
		if item.URL == "" {
			continue
		}
		formats = append(formats, ExtractedFormat{
			FormatID: "hls-" + qKey,
			URL:      item.URL,
			Ext:      "mp4",
			Protocol: "m3u8_native",
			Quality:  "HLS",
			Height:   1080,
		})
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Rumble video formats found")
	}
	sortExtractedFormats(formats)
	title := cleanVideoTitle(data.Title)
	if title == "" {
		title = "rumble_" + embedID
	}
	return &VideoExtractResult{
		Extractor:  "Rumble",
		VideoID:    embedID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		Thumbnail:  data.I,
		Duration:   data.Duration,
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

func extractStreamable(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	m := reStreamableID.FindStringSubmatch(rawURL)
	if len(m) < 2 {
		return nil, fmt.Errorf("invalid Streamable URL")
	}
	vidID := m[1]
	apiURL := fmt.Sprintf("https://api.streamable.com/videos/%s", vidID)
	body, err := fetchSimpleWebpage(ctx, apiURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractStreamable: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	var info struct {
		Title        string `json:"title"`
		ThumbnailURL string `json:"thumbnail_url"`
		Files        map[string]struct {
			URL    string  `json:"url"`
			Width  int     `json:"width"`
			Height int     `json:"height"`
			Size   int64   `json:"size"`
			Length float64 `json:"duration"`
		} `json:"files"`
	}
	if err := json.Unmarshal([]byte(body), &info); err != nil {
		logger.Errorf("[Downloader] extractStreamable: json.Unmarshal failed: %v", err)
		return nil, err
	}

	var formats []ExtractedFormat
	var duration int
	for k, f := range info.Files {
		u := f.URL
		if strings.HasPrefix(u, "//") {
			u = "https:" + u
		}
		if u == "" {
			continue
		}
		if duration == 0 && f.Length > 0 {
			duration = int(f.Length)
		}
		h := f.Height
		if h == 0 {
			h = 720
		}
		formats = append(formats, ExtractedFormat{
			FormatID: k,
			URL:      u,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  fmt.Sprintf("%dp", h),
			Height:   h,
			Width:    f.Width,
			Filesize: f.Size,
		})
	}
	if len(formats) == 0 {
		return nil, fmt.Errorf("no Streamable files found")
	}
	sortExtractedFormats(formats)
	title := cleanVideoTitle(info.Title)
	if title == "" {
		title = "streamable_" + vidID
	}
	thumb := info.ThumbnailURL
	if strings.HasPrefix(thumb, "//") {
		thumb = "https:" + thumb
	}
	return &VideoExtractResult{
		Extractor:  "Streamable",
		VideoID:    vidID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		Thumbnail:  thumb,
		Duration:   duration,
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

func extractRedGifs(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	m := reRedGifsID.FindStringSubmatch(rawURL)
	if len(m) < 2 {
		return nil, fmt.Errorf("invalid RedGifs URL")
	}
	gifID := strings.ToLower(m[1])

	authBody, err := fetchSimpleWebpage(ctx, "https://api.redgifs.com/v2/auth/temporary", nil)
	if err != nil {
		logger.Errorf("[Downloader] extractRedGifs: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}
	var auth struct {
		Token string `json:"token"`
	}
	if err := json.Unmarshal([]byte(authBody), &auth); err != nil || auth.Token == "" {
		return nil, fmt.Errorf("failed to obtain RedGifs temporary auth token")
	}

	hdrs := map[string]string{
		"Authorization": "Bearer " + auth.Token,
		"Referer":       "https://www.redgifs.com/",
	}
	infoBody, err := fetchSimpleWebpage(ctx, "https://api.redgifs.com/v2/gifs/"+gifID, hdrs)
	if err != nil {
		logger.Errorf("[Downloader] extractRedGifs: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}
	var data struct {
		Gif struct {
			ID       string  `json:"id"`
			Duration float64 `json:"duration"`
			URLs     struct {
				HD     string `json:"hd"`
				SD     string `json:"sd"`
				Poster string `json:"poster"`
			} `json:"urls"`
		} `json:"gif"`
	}
	if err := json.Unmarshal([]byte(infoBody), &data); err != nil {
		logger.Errorf("[Downloader] extractRedGifs: json.Unmarshal failed: %v", err)
		return nil, err
	}

	var formats []ExtractedFormat
	dlHdrs := map[string]string{"Referer": "https://www.redgifs.com/"}
	if data.Gif.URLs.HD != "" {
		formats = append(formats, ExtractedFormat{
			FormatID: "hd",
			URL:      data.Gif.URLs.HD,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  "1080p (HD)",
			Height:   1080,
			Headers:  dlHdrs,
		})
	}
	if data.Gif.URLs.SD != "" {
		formats = append(formats, ExtractedFormat{
			FormatID: "sd",
			URL:      data.Gif.URLs.SD,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  "480p (SD)",
			Height:   480,
			Headers:  dlHdrs,
		})
	}
	if len(formats) == 0 {
		return nil, fmt.Errorf("no RedGifs MP4 URLs found")
	}
	title := "redgifs_" + gifID
	return &VideoExtractResult{
		Extractor:  "RedGifs",
		VideoID:    gifID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		Thumbnail:  data.Gif.URLs.Poster,
		Duration:   int(data.Gif.Duration),
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

func extractBilibili(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	hdrs := map[string]string{
		"Referer": "https://www.bilibili.com/",
	}
	for k, v := range customHeaders {
		hdrs[k] = v
	}
	pageHTML, err := fetchSimpleWebpage(ctx, rawURL, hdrs)
	if err != nil {
		logger.Errorf("[Downloader] extractBilibili: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	title := cleanVideoTitle(extractPageTitle(pageHTML))
	var formats []ExtractedFormat

	if m := reBilibiliPlayInfo.FindStringSubmatch(pageHTML); len(m) == 2 {
		var playInfo struct {
			Data struct {
				Durl []struct {
					URL  string `json:"url"`
					Size int64  `json:"size"`
				} `json:"durl"`
				Dash struct {
					Video []struct {
						ID      int    `json:"id"`
						BaseURL string `json:"baseUrl"`
						Height  int    `json:"height"`
						Width   int    `json:"width"`
					} `json:"video"`
				} `json:"dash"`
			} `json:"data"`
		}
		if json.Unmarshal([]byte(m[1]), &playInfo) == nil {
			for i, d := range playInfo.Data.Durl {
				if d.URL != "" {
					formats = append(formats, ExtractedFormat{
						FormatID: fmt.Sprintf("durl-%d", i),
						URL:      d.URL,
						Ext:      "mp4",
						Protocol: "https",
						Quality:  "720p",
						Height:   720,
						Filesize: d.Size,
						Headers:  hdrs,
					})
				}
			}
			for _, v := range playInfo.Data.Dash.Video {
				if v.BaseURL != "" {
					formats = append(formats, ExtractedFormat{
						FormatID: fmt.Sprintf("dash-%d", v.ID),
						URL:      v.BaseURL,
						Ext:      "mp4",
						Protocol: "https",
						Quality:  fmt.Sprintf("%dp", v.Height),
						Height:   v.Height,
						Width:    v.Width,
						Headers:  hdrs,
					})
				}
			}
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Bilibili video streams found")
	}
	sortExtractedFormats(formats)
	if title == "" {
		title = "bilibili_video"
	}
	return &VideoExtractResult{
		Extractor:  "Bilibili",
		Title:      title,
		Filename:   sanitizeVideoFilename(title, formats[0].Quality, "mp4"),
		WebpageURL: rawURL,
		BestFormat: formats[0],
		Formats:    formats,
	}, nil
}

// Helper: fetch webpage and return cookies + final redirect URL
func fetchWebpageWithCookies(ctx context.Context, rawURL string, customHeaders map[string]string) (string, string, string, error) {
	client, jar := newPornhubHTTPClient("pc")
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		logger.Errorf("[Downloader] fetchWebpageWithCookies: http.NewRequestWithContext failed: %v", err)
		return "", rawURL, "", err
	}
	applyRequestHeaders(req, customHeaders)
	resp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[Downloader] fetchWebpageWithCookies: client.Do failed: %v", err)
		return "", rawURL, "", err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 8*1024*1024))
	if err != nil {
		logger.Errorf("[Downloader] fetchWebpageWithCookies: io.ReadAll failed: %v", err)
		return "", rawURL, "", err
	}
	finalURL := rawURL
	var cookiesStr string
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
		if jar != nil {
			var parts []string
			for _, c := range jar.Cookies(resp.Request.URL) {
				parts = append(parts, c.Name+"="+c.Value)
			}
			cookiesStr = strings.Join(parts, "; ")
		}
	}
	return string(body), finalURL, cookiesStr, nil
}

func unescapeJSONStringURL(raw string) string {
	var unescaped string
	if err := json.Unmarshal([]byte(`"`+raw+`"`), &unescaped); err == nil {
		return strings.TrimSpace(unescaped)
	}
	s := strings.ReplaceAll(raw, `\/`, `/`)
	s = strings.ReplaceAll(s, `\u0026`, `&`)
	s = strings.ReplaceAll(s, `\u0025`, `%`)
	return html.UnescapeString(strings.TrimSpace(s))
}
