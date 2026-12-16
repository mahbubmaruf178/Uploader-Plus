package http

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"uploaderplus/pkg/logger"
)

// ExtractedFormat represents a single video quality/format extracted from a watch page (modeled after yt-dlp formats).
type ExtractedFormat struct {
	FormatID  string            `json:"formatId"`
	URL       string            `json:"url"`
	Ext       string            `json:"ext"`      // "mp4", "m3u8", "webm"
	Protocol  string            `json:"protocol"` // "https", "m3u8_native"
	Quality   string            `json:"quality"`  // e.g. "1080p", "720p", "480p"
	Height    int               `json:"height"`
	Width     int               `json:"width,omitempty"`
	Filesize  int64             `json:"filesize,omitempty"`
	Headers   map[string]string `json:"headers,omitempty"`
	IsDefault bool              `json:"isDefault,omitempty"`
}

// VideoExtractResult holds metadata and all available formats extracted from a video page.
type VideoExtractResult struct {
	Extractor    string            `json:"extractor"` // e.g. "PornHub", "XVideos", "XHamster", "SpankBang"
	VideoID      string            `json:"videoId"`
	Title        string            `json:"title"`
	Filename     string            `json:"filename"`
	Thumbnail    string            `json:"thumbnail,omitempty"`
	Duration     int               `json:"duration,omitempty"`
	Uploader     string            `json:"uploader,omitempty"`
	WebpageURL   string            `json:"webpageUrl"`
	BestFormat   ExtractedFormat   `json:"bestFormat"`
	Formats      []ExtractedFormat `json:"formats"`
	PlaylistURLs []string          `json:"playlistUrls,omitempty"`
}

var (
	// Pornhub viewkey / embed / shorties / gif URL patterns (modeled after yt_dlp/extractor/pornhub.py PornHubBaseIE & PornHubIE)
	rePornhubURL           = regexp.MustCompile(`(?i)https?://(?:[^/]+\.)?(?:pornhub(?:premium)?\.(?:com|net|org)|thumbzilla\.com)/(?:(?:view_video\.php\?.*?\bviewkey=|embed/|shorties/|gif/|video/)([a-zA-Z0-9_-]+))`)
	rePornhubPlaylistLinks = regexp.MustCompile(`(?i)href=["']([^"']*?/view_video\.php\?viewkey=[a-zA-Z0-9_-]+)["']`)

	// Pornhub flashvars_<id> JSON assignment
	rePornhubFlashvars         = regexp.MustCompile(`(?s)var\s+flashvars_\d+\s*=\s*(\{.+?\});\s*\n`)
	rePornhubFlashvarsFallback = regexp.MustCompile(`(?s)flashvars_\d+\s*=\s*(\{.+?\})\s*;\s*(?:var\s+|window\.|playerObjList)`)
	rePornhubShortiesJSON      = regexp.MustCompile(`(?s)JSON_SHORTIES\s*=\s*(\[.+?\]);`)

	// Pornhub obfuscated JS variable reconstruction (modeled after pornhub.py tv/pc var media_<n> & var quality_<n>p)
	rePornhubJSVarAssign = regexp.MustCompile(`var\s+([a-zA-Z0-9_]+)\s*=\s*(.+?);`)
	rePornhubJSComments  = regexp.MustCompile(`/\*.*?\*/`)

	// MindGeek / Aylo sister sites (RedTube, YouPorn, Tube8)
	reMindGeekMediaDefs = regexp.MustCompile(`(?s)["']?mediaDefinitions["']?\s*:\s*(\[\s*\{.+?\}\s*\])`)

	// XVideos / XNXX html5player extraction (modeled after yt_dlp/extractor/xvideos.py)
	reXVideosTitle   = regexp.MustCompile(`setVideoTitle\s*\(\s*(['"])(.*?)['"]\s*\)`)
	reXVideosURLHigh = regexp.MustCompile(`setVideoUrlHigh\s*\(\s*(['"])(https?://.*?)['"]\s*\)`)
	reXVideosURLLow  = regexp.MustCompile(`setVideoUrlLow\s*\(\s*(['"])(https?://.*?)['"]\s*\)`)
	reXVideosHLS     = regexp.MustCompile(`setVideoHLS\s*\(\s*(['"])(https?://.*?)['"]\s*\)`)
	reXVideosThumb   = regexp.MustCompile(`setThumbUrl(?:169)?\s*\(\s*(['"])(https?://.*?)['"]\s*\)`)

	// SpankBang stream_data extraction (modeled after yt_dlp/extractor/spankbang.py)
	reSpankBangStreamData = regexp.MustCompile(`(?s)var\s+stream_data\s*=\s*(\{.+?\})\s*;`)

	// xHamster window.initials extraction (modeled after yt_dlp/extractor/xhamster.py)
	reXHamsterInitials = regexp.MustCompile(`(?s)window\.initials\s*=\s*(\{.+?\})\s*;\s*</script>`)

	// Eporner video extraction (modeled after yt_dlp/extractor/eporner.py)
	reEpornerVidHash = regexp.MustCompile(`(?s)vid\s*:\s*['"]([0-9a-zA-Z]+)['"].*?hash\s*:\s*['"]([0-9a-fA-F]{32})['"]`)
	reEpornerDload   = regexp.MustCompile(`(?i)href=["'](/dload/[^"']+\.mp4)["'][^>]*>([^<]+)</a>`)

	// Motherless / Beeg / TnaFlix / Generic HTML5 video sources
	reMotherlessFileURL = regexp.MustCompile(`(?s)__fileurl\s*=\s*['"](https?://[^'"]+)['"]`)
	reGenericVideoSrc   = regexp.MustCompile(`(?i)<source[^>]+src=["'](https?://[^"']+\.(?:mp4|m3u8)[^"']*)["'][^>]*>`)
	reGenericJSONStream = regexp.MustCompile(`(?i)["'](?:file|videoUrl|video_url|contentUrl|stream_url|hls|mp4)["']\s*:\s*["'](https?:\\?/\\?/[^"']+\.(?:mp4|m3u8)[^"']*)["']`)
	reHTMLTitle         = regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`)
	reOGTitle           = regexp.MustCompile(`(?is)<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']`)
	reOGImage           = regexp.MustCompile(`(?is)<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']`)

	// Quality / filename helpers
	reQualityNumber        = regexp.MustCompile(`(\d{3,4})`)
	reURLResolution        = regexp.MustCompile(`(?i)(?:_|/|-|\b)(2160|1440|1080|720|480|360|240)P?(?:_|/|\.|\b)`)
	reInvalidFilenameChars = regexp.MustCompile(`[<>:"/\\|?*\x00-\x1f]+`)
)

// IsSupportedVideoSiteURL checks if a URL belongs to Pornhub or another adult/video streaming site
// that requires webpage stream extraction rather than direct raw file downloading.
func IsSupportedVideoSiteURL(rawURL string) bool {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || u.Host == "" {
		return false
	}
	host := strings.ToLower(u.Hostname())
	lowerPath := strings.ToLower(u.Path)

	// If it is already a direct media file or HLS manifest on a CDN, it does not need webpage extraction
	for _, directExt := range []string{".mp4", ".mkv", ".webm", ".m3u8", ".ts", ".avi", ".mov", ".flv", ".mp3", ".zip", ".rar", ".torrent"} {
		if strings.HasSuffix(lowerPath, directExt) {
			return false
		}
	}

	adultHosts := []string{
		"pornhub.com", "pornhub.org", "pornhub.net", "pornhubpremium.com", "thumbzilla.com",
		"xvideos.com", "xvideos.es", "xvideos2.com", "xvideos3.com", "xv-ru.com",
		"xnxx.com", "xnxx.tv", "xnxx.es", "xnxx2.com",
		"xhamster.com", "xhamster.desi", "xhamster.one", "xhamster2.com", "xhamster3.com", "xhwebsite.com",
		"spankbang.com", "spankbang.party",
		"redtube.com", "redtube.net",
		"youporn.com", "youporngay.com",
		"tube8.com", "tube8.es", "tube8.fr",
		"eporner.com",
		"tnaflix.com", "empflix.com", "moviefap.com",
		"motherless.com",
		"beeg.com",
		"txxx.com", "upornia.com", "hclips.com", "vjav.com", "hotmovs.com",
		"drtuber.com", "nuvid.com", "sunporno.com", "anysex.com", "4tube.com", "porntube.com",
	}
	for _, domain := range adultHosts {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return true
		}
	}
	return isPopularVideoSiteHost(host)
}

type videoExtractorFunc func(ctx context.Context, pageURL string, customHeaders map[string]string) (*VideoExtractResult, error)

type siteExtractorRule struct {
	contains []string
	exact    []string
	suffixes []string
	extract  videoExtractorFunc
}

var siteExtractorRules = []siteExtractorRule{
	{contains: []string{"youtube.com", "youtu.be", "youtube-nocookie.com"}, extract: extractYouTube},
	{contains: []string{"tiktok.com"}, extract: extractTikTok},
	{exact: []string{"twitter.com", "x.com"}, suffixes: []string{".twitter.com", ".x.com"}, extract: extractTwitter},
	{contains: []string{"instagram.com", "instagr.am"}, extract: extractInstagram},
	{contains: []string{"facebook.com", "fb.watch"}, exact: []string{"fb.com"}, extract: extractFacebook},
	{contains: []string{"reddit.com", "redd.it"}, extract: extractReddit},
	{contains: []string{"vimeo.com"}, extract: extractVimeo},
	{contains: []string{"dailymotion.com", "dai.ly"}, extract: extractDailymotion},
	{contains: []string{"twitch.tv"}, extract: extractTwitch},
	{contains: []string{"rumble.com"}, extract: extractRumble},
	{contains: []string{"streamable.com"}, extract: extractStreamable},
	{contains: []string{"redgifs.com", "gfycat.com"}, extract: extractRedGifs},
	{contains: []string{"bilibili.com", "b23.tv"}, extract: extractBilibili},
	{contains: []string{"xvideos", "xv-ru", "xnxx"}, extract: extractXVideosOrXNXX},
	{contains: []string{"spankbang"}, extract: extractSpankBang},
	{contains: []string{"xhamster", "xhwebsite"}, extract: extractXHamster},
	{contains: []string{"redtube", "youporn", "tube8"}, extract: extractMindGeekSite},
	{contains: []string{"eporner"}, extract: extractEporner},
}

func matchesSiteRule(host string, rule siteExtractorRule) bool {
	for _, s := range rule.contains {
		if strings.Contains(host, s) {
			return true
		}
	}
	for _, s := range rule.exact {
		if host == s {
			return true
		}
	}
	for _, s := range rule.suffixes {
		if strings.HasSuffix(host, s) {
			return true
		}
	}
	return false
}

func extractWithSiteRules(ctx context.Context, host, pageURL string, customHeaders map[string]string) *VideoExtractResult {
	for _, rule := range siteExtractorRules {
		if matchesSiteRule(host, rule) {
			if res, err := rule.extract(ctx, pageURL, customHeaders); err == nil && res != nil && len(res.Formats) > 0 {
				return res
			}
			return nil
		}
	}
	return nil
}

func extractPornhubOrFallback(ctx context.Context, pageURL string, customHeaders map[string]string) (*VideoExtractResult, bool, error) {
	res, err := extractPornhub(ctx, pageURL, customHeaders)
	if err == nil && res != nil && len(res.Formats) > 0 {
		return res, true, nil
	}
	if fallback, fbErr := tryYtDlpBinaryFallback(ctx, pageURL, customHeaders); fbErr == nil && fallback != nil {
		return fallback, true, nil
	}
	if err != nil {
		logger.Errorf("[Downloader] ExtractVideoInfo error: %v", err)
		return nil, true, err
	}
	return nil, false, nil
}

// ExtractVideoInfo extracts direct video stream formats and metadata from popular video platforms
// (YouTube, TikTok, Twitter/X, Instagram, Facebook, Reddit, Vimeo, Dailymotion, Twitch, Bilibili, Rumble, Streamable, RedGifs)
// and adult video sites (Pornhub, XVideos, XNXX, xHamster, SpankBang, RedTube, YouPorn, Tube8, Eporner).
func ExtractVideoInfo(ctx context.Context, pageURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	u, err := url.Parse(strings.TrimSpace(pageURL))
	if err != nil {
		logger.Errorf("[Downloader] ExtractVideoInfo: url.Parse failed: %v", err)
		return nil, fmt.Errorf("invalid URL: %w", err)
	}
	host := strings.ToLower(u.Hostname())
	if strings.Contains(host, "pornhub") || strings.Contains(host, "thumbzilla") {
		if res, done, fbErr := extractPornhubOrFallback(ctx, pageURL, customHeaders); done {
			return res, fbErr
		}
	}
	if res := extractWithSiteRules(ctx, host, pageURL, customHeaders); res != nil {
		return res, nil
	}
	if res, err := extractGenericAdultVideo(ctx, pageURL, customHeaders); err == nil && res != nil && len(res.Formats) > 0 {
		return res, nil
	}
	if fallback, fbErr := tryYtDlpBinaryFallback(ctx, pageURL, customHeaders); fbErr == nil && fallback != nil {
		return fallback, nil
	}
	return nil, fmt.Errorf("unable to extract video stream from %s", pageURL)
}

// ---------------------------------------------------------------------------
// 1. PORNHUB EXTRACTOR (Modeled after yt_dlp/extractor/pornhub.py)
// ---------------------------------------------------------------------------

type pornhubMediaDef struct {
	DefaultQuality any    `json:"defaultQuality"`
	Format         string `json:"format"`
	VideoURL       string `json:"videoUrl"`
	Quality        any    `json:"quality"`
	Remote         bool   `json:"remote"`
}

type pornhubFlashvars struct {
	VideoTitle       string            `json:"video_title"`
	ImageURL         string            `json:"image_url"`
	VideoDuration    any               `json:"video_duration"`
	LinkURL          string            `json:"link_url"`
	Closed           any               `json:"closed"`
	MediaDefinitions []pornhubMediaDef `json:"mediaDefinitions"`
}

func newPornhubHTTPClient(platform string) (*http.Client, *cookiejar.Jar) {
	jar, _ := cookiejar.New(nil)
	if platform == "" {
		platform = "pc"
	}
	// Pre-populate yt-dlp PornHubBaseIE age-disclaimer & platform cookies across pornhub domains
	domains := []string{
		"https://www.pornhub.com",
		"https://www.pornhub.org",
		"https://www.pornhubpremium.com",
		"https://www.thumbzilla.com",
	}
	for _, d := range domains {
		if parsed, err := url.Parse(d); err == nil {
			jar.SetCookies(parsed, []*http.Cookie{
				{Name: "age_verified", Value: "1", Path: "/", Domain: parsed.Hostname()},
				{Name: "accessAgeDisclaimerPH", Value: "1", Path: "/", Domain: parsed.Hostname()},
				{Name: "accessAgeDisclaimerUK", Value: "1", Path: "/", Domain: parsed.Hostname()},
				{Name: "accessPH", Value: "1", Path: "/", Domain: parsed.Hostname()},
				{Name: "platform", Value: platform, Path: "/", Domain: parsed.Hostname()},
			})
		}
	}

	client := &http.Client{
		Jar:     jar,
		Timeout: 25 * time.Second,
	}
	return client, jar
}

func fetchPornhubWebpage(ctx context.Context, client *http.Client, targetURL string, platform string, customHeaders map[string]string) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
	if err != nil {
		logger.Errorf("[Downloader] fetchPornhubWebpage: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	applyRequestHeaders(req, customHeaders)
	req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")

	// Merge required age-verification & platform cookies with any user-provided Cookie header
	baseCookies := fmt.Sprintf("age_verified=1; accessAgeDisclaimerPH=1; accessAgeDisclaimerUK=1; accessPH=1; platform=%s", platform)
	if existing := req.Header.Get("Cookie"); existing != "" {
		req.Header.Set("Cookie", existing+"; "+baseCookies)
	} else {
		req.Header.Set("Cookie", baseCookies)
	}

	resp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[Downloader] fetchPornhubWebpage: client.Do failed: %v", err)
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
		return "", fmt.Errorf("video not found on Pornhub (HTTP %d)", resp.StatusCode)
	}

	bodyBytes, err := io.ReadAll(io.LimitReader(resp.Body, 8*1024*1024))
	if err != nil {
		logger.Errorf("[Downloader] fetchPornhubWebpage: io.ReadAll failed: %v", err)
		return "", err
	}
	pageHTML := string(bodyBytes)

	if strings.Contains(pageHTML, `<body onload="go()">`) || strings.Contains(pageHTML, "function leastFactor(") {
		return "", fmt.Errorf("Pornhub gated this request with an anti-bot JS challenge (KEY/RNKEY). Please open the video in your browser, copy your browser Cookie header, and paste it into Custom HTTP Headers -> Cookie")
	}

	return pageHTML, nil
}

// extractBalancedFlashvarsJSON extracts the full balanced JSON object from `flashvars_<id> = {...}`
func extractBalancedFlashvarsJSON(pageHTML string) string {
	idx := strings.Index(pageHTML, "flashvars_")
	if idx == -1 {
		return ""
	}
	sub := pageHTML[idx:]
	eqIdx := strings.IndexByte(sub, '=')
	if eqIdx == -1 {
		return ""
	}
	sub = sub[eqIdx+1:]
	braceStart := strings.IndexByte(sub, '{')
	if braceStart == -1 {
		return ""
	}
	sub = sub[braceStart:]
	depth := 0
	inStr := false
	escaped := false
	for i := 0; i < len(sub); i++ {
		ch := sub[i]
		if escaped {
			escaped = false
			continue
		}
		if ch == '\\' && inStr {
			escaped = true
			continue
		}
		if ch == '"' {
			inStr = !inStr
			continue
		}
		if !inStr {
			if ch == '{' {
				depth++
			} else if ch == '}' {
				depth--
				if depth == 0 {
					return sub[:i+1]
				}
			}
		}
	}
	return ""
}

func extractPornhubVideoID(rawURL string) string {
	if m := rePornhubURL.FindStringSubmatch(rawURL); len(m) >= 2 && m[1] != "" {
		return m[1]
	}
	if u, err := url.Parse(rawURL); err == nil {
		if vk := strings.TrimSpace(u.Query().Get("viewkey")); vk != "" {
			return vk
		}
	}
	return ""
}

func extractPornhub(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	videoID := extractPornhubVideoID(rawURL)
	client, _ := newPornhubHTTPClient("pc")
	if videoID == "" {
		return extractPornhubPlaylist(ctx, client, rawURL, customHeaders)
	}

	dlBase := resolvePornhubBaseURL(rawURL)
	st := &pornhubExtractState{
		client:   client,
		rawURL:   rawURL,
		watchURL: fmt.Sprintf("%s/view_video.php?viewkey=%s", dlBase, videoID),
		dlBase:   dlBase,
		videoID:  videoID,
		seenURLs: make(map[string]bool),
	}
	st.collectShorties(ctx, customHeaders)
	lastErr := st.collectWatchPages(ctx, customHeaders)
	if len(st.formats) == 0 {
		lastErr = st.collectEmbedPage(ctx, customHeaders, lastErr)
	}
	return st.buildResult(lastErr)
}

type pornhubExtractState struct {
	client   *http.Client
	rawURL   string
	watchURL string
	dlBase   string
	videoID  string
	formats  []ExtractedFormat
	seenURLs map[string]bool
	title    string
	thumb    string
	duration int
}

func extractPornhubPlaylist(ctx context.Context, client *http.Client, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	pageHTML, err := fetchPornhubWebpage(ctx, client, rawURL, "pc", customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractPornhub: fetchPornhubWebpage failed: %v", err)
		return nil, err
	}
	playlist := collectPornhubPlaylistURLs(rawURL, pageHTML)
	if len(playlist) > 0 {
		firstRes, err := extractPornhub(ctx, playlist[0], customHeaders)
		if err == nil && firstRes != nil {
			firstRes.PlaylistURLs = playlist
			return firstRes, nil
		}
	}
	return nil, fmt.Errorf("pornhub URL does not contain a valid viewkey or video playlist")
}

func collectPornhubPlaylistURLs(rawURL, pageHTML string) []string {
	matches := rePornhubPlaylistLinks.FindAllStringSubmatch(pageHTML, -1)
	seen := make(map[string]bool)
	var playlist []string
	baseURL, _ := url.Parse(rawURL)
	for _, m := range matches {
		if len(m) < 2 {
			continue
		}
		rel, err := url.Parse(html.UnescapeString(m[1]))
		if err != nil {
			logger.Errorf("[Downloader] extractPornhub: url.Parse failed: %v", err)
			continue
		}
		vid := extractPornhubVideoID(baseURL.ResolveReference(rel).String())
		if vid != "" && !seen[vid] {
			seen[vid] = true
			playlist = append(playlist, fmt.Sprintf("https://www.pornhub.com/view_video.php?viewkey=%s", vid))
		}
	}
	return playlist
}

func resolvePornhubBaseURL(rawURL string) string {
	u, _ := url.Parse(rawURL)
	if u == nil || u.Host == "" {
		return "https://www.pornhub.com"
	}
	lh := strings.ToLower(u.Hostname())
	if strings.Contains(lh, "pornhubpremium") {
		return "https://www.pornhubpremium.com"
	}
	if !strings.Contains(lh, "pornhub") && !strings.Contains(lh, "thumbzilla") {
		return u.Scheme + "://" + u.Host
	}
	return "https://www.pornhub.com"
}

func (s *pornhubExtractState) collectShorties(ctx context.Context, customHeaders map[string]string) {
	if !strings.Contains(strings.ToLower(s.rawURL), "/shorties/") {
		return
	}
	shortiesHTML, err := fetchPornhubWebpage(ctx, s.client, s.rawURL, "pc", customHeaders)
	if err != nil {
		return
	}
	m := rePornhubShortiesJSON.FindStringSubmatch(shortiesHTML)
	if len(m) != 2 {
		return
	}
	var shorties []struct {
		Vkey             string            `json:"vkey"`
		VideoTitle       string            `json:"videoTitle"`
		ImageURL         string            `json:"imageUrl"`
		MediaDefinitions []pornhubMediaDef `json:"mediaDefinitions"`
	}
	if json.Unmarshal([]byte(m[1]), &shorties) != nil || len(shorties) == 0 {
		return
	}
	target := selectPornhubShortie(shorties, s.videoID)
	s.title = target.VideoTitle
	s.thumb = target.ImageURL
	collectPornhubMediaDefinitions(ctx, s.client, s.watchURL, target.MediaDefinitions, customHeaders, &s.formats, s.seenURLs)
}

func selectPornhubShortie(shorties []struct {
	Vkey             string            `json:"vkey"`
	VideoTitle       string            `json:"videoTitle"`
	ImageURL         string            `json:"imageUrl"`
	MediaDefinitions []pornhubMediaDef `json:"mediaDefinitions"`
}, videoID string) struct {
	Vkey             string            `json:"vkey"`
	VideoTitle       string            `json:"videoTitle"`
	ImageURL         string            `json:"imageUrl"`
	MediaDefinitions []pornhubMediaDef `json:"mediaDefinitions"`
} {
	for _, sh := range shorties {
		if sh.Vkey == videoID {
			return sh
		}
	}
	return shorties[0]
}

func (s *pornhubExtractState) collectWatchPages(ctx context.Context, customHeaders map[string]string) error {
	var lastErr error
	for _, platform := range []string{"pc", "tv"} {
		pageHTML, err := fetchPornhubWebpage(ctx, s.client, s.watchURL, platform, customHeaders)
		if err != nil {
			logger.Errorf("[Downloader] extractPornhub: fetchPornhubWebpage failed: %v", err)
			lastErr = err
			continue
		}
		if pageHTML == "" {
			continue
		}
		s.parsePage(ctx, pageHTML, s.watchURL, customHeaders, false)
		if hasDirectMP4Formats(s.formats) {
			break
		}
	}
	return lastErr
}

func hasDirectMP4Formats(formats []ExtractedFormat) bool {
	if len(formats) < 2 {
		return false
	}
	for _, f := range formats {
		if f.Ext == "mp4" && f.Protocol == "https" {
			return true
		}
	}
	return false
}

func (s *pornhubExtractState) collectEmbedPage(ctx context.Context, customHeaders map[string]string, lastErr error) error {
	embedURL := fmt.Sprintf("%s/embed/%s", s.dlBase, s.videoID)
	embedHTML, err := fetchPornhubWebpage(ctx, s.client, embedURL, "pc", customHeaders)
	if err == nil && embedHTML != "" {
		s.parsePage(ctx, embedHTML, embedURL, customHeaders, true)
		return lastErr
	}
	if err != nil && lastErr == nil {
		logger.Errorf("[Downloader] extractPornhub error: %v", err)
		return err
	}
	return lastErr
}

func (s *pornhubExtractState) parsePage(ctx context.Context, pageHTML, pageURL string, customHeaders map[string]string, isEmbed bool) {
	if s.title == "" {
		s.title = extractPageTitle(pageHTML)
	}
	if !isEmbed && s.thumb == "" {
		if m := reOGImage.FindStringSubmatch(pageHTML); len(m) == 2 {
			s.thumb = html.UnescapeString(strings.TrimSpace(m[1]))
		}
	}
	if fvJSON := findPornhubFlashvarsJSON(pageHTML); fvJSON != "" {
		var fv pornhubFlashvars
		if json.Unmarshal([]byte(fvJSON), &fv) == nil {
			s.applyFlashvars(ctx, &fv, pageURL, customHeaders, isEmbed)
		}
	}
	parsePornhubObfuscatedJSVars(ctx, s.client, pageHTML, pageURL, customHeaders, &s.formats, s.seenURLs)
}

func findPornhubFlashvarsJSON(pageHTML string) string {
	if fvJSON := extractBalancedFlashvarsJSON(pageHTML); fvJSON != "" {
		return fvJSON
	}
	if m := rePornhubFlashvars.FindStringSubmatch(pageHTML); len(m) == 2 {
		return m[1]
	}
	if m := rePornhubFlashvarsFallback.FindStringSubmatch(pageHTML); len(m) == 2 {
		return m[1]
	}
	return ""
}

func (s *pornhubExtractState) applyFlashvars(ctx context.Context, fv *pornhubFlashvars, pageURL string, customHeaders map[string]string, isEmbed bool) {
	if fv.VideoTitle != "" && (!isEmbed || s.title == "") {
		s.title = fv.VideoTitle
	}
	if !isEmbed && fv.ImageURL != "" && s.thumb == "" {
		s.thumb = fv.ImageURL
	}
	if !isEmbed {
		if dur := parseAnyInt(fv.VideoDuration); dur > 0 {
			s.duration = dur
		}
	}
	collectPornhubMediaDefinitions(ctx, s.client, pageURL, fv.MediaDefinitions, customHeaders, &s.formats, s.seenURLs)
}

func (s *pornhubExtractState) buildResult(lastErr error) (*VideoExtractResult, error) {
	if len(s.formats) == 0 {
		if lastErr != nil {
			logger.Errorf("[Downloader] extractPornhub error: %v", lastErr)
			return nil, lastErr
		}
		return nil, fmt.Errorf("pornhub extractor could not find any playable media streams for %s", s.videoID)
	}
	title := s.title
	if title == "" {
		title = "pornhub_" + s.videoID
	}
	title = cleanVideoTitle(title)
	sortExtractedFormats(s.formats)
	best := s.formats[0]
	best.IsDefault = true
	s.formats[0].IsDefault = true
	return &VideoExtractResult{
		Extractor:  "PornHub",
		VideoID:    s.videoID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		Thumbnail:  s.thumb,
		Duration:   s.duration,
		WebpageURL: s.watchURL,
		BestFormat: best,
		Formats:    s.formats,
	}, nil
}

func collectPornhubMediaDefinitions(
	ctx context.Context,
	client *http.Client,
	refererURL string,
	defs []pornhubMediaDef,
	customHeaders map[string]string,
	formats *[]ExtractedFormat,
	seenURLs map[string]bool,
) {
	// Collect candidate URLs; some mediaDefinitions entries are remote JSON endpoints (format="mp4" or "hls")
	for _, md := range defs {
		vURL := strings.TrimSpace(md.VideoURL)
		if vURL == "" || seenURLs[vURL] {
			continue
		}

		height := parseQualityHeight(md.Quality)
		isDefault := false
		switch v := md.DefaultQuality.(type) {
		case bool:
			isDefault = v
		case float64:
			isDefault = v != 0
		case int:
			isDefault = v != 0
		}

		// Check if videoUrl is a JSON API endpoint (e.g. /video/get_media?s=... or format="mp4" with no height)
		uParsed, uErr := url.Parse(vURL)
		isJSONEndpoint := md.Remote ||
			(uErr == nil && (strings.HasSuffix(strings.ToLower(uParsed.Path), ".json") || strings.Contains(strings.ToLower(uParsed.Path), "get_media"))) ||
			(strings.EqualFold(md.Format, "mp4") && height == 0 && !strings.Contains(strings.ToLower(vURL), ".mp4"))

		if isJSONEndpoint {
			seenURLs[vURL] = true
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, vURL, nil)
			if err != nil {
				logger.Errorf("[Downloader] collectPornhubMediaDefinitions: http.NewRequestWithContext failed: %v", err)
				continue
			}
			applyRequestHeaders(req, customHeaders)
			req.Header.Set("Referer", refererURL)
			req.Header.Set("Accept", "application/json, text/javascript, */*; q=0.01")

			resp, err := client.Do(req)
			if err != nil {
				logger.Errorf("[Downloader] collectPornhubMediaDefinitions: client.Do failed: %v", err)
				continue
			}
			body, _ := io.ReadAll(io.LimitReader(resp.Body, 2*1024*1024))
			resp.Body.Close()

			var subDefs []pornhubMediaDef
			if json.Unmarshal(body, &subDefs) == nil && len(subDefs) > 0 {
				for _, sd := range subDefs {
					subURL := strings.TrimSpace(sd.VideoURL)
					if subURL == "" || seenURLs[subURL] {
						continue
					}
					seenURLs[subURL] = true
					subHeight := parseQualityHeight(sd.Quality)
					addPornhubFormat(formats, subURL, sd.Format, subHeight, refererURL, customHeaders, false)
				}
			}
			continue
		}

		seenURLs[vURL] = true
		addPornhubFormat(formats, vURL, md.Format, height, refererURL, customHeaders, isDefault)
	}
}

// parsePornhubObfuscatedJSVars evaluates Pornhub's inline `var <name> = "...";` string concatenations
// (modeled after PorhubIE's `_parse_js_vars` in yt_dlp/extractor/pornhub.py).
func parsePornhubObfuscatedJSVars(
	ctx context.Context,
	client *http.Client,
	webpage string,
	refererURL string,
	customHeaders map[string]string,
	formats *[]ExtractedFormat,
	seenURLs map[string]bool,
) {
	cleaned := rePornhubJSComments.ReplaceAllString(webpage, "")
	matches := rePornhubJSVarAssign.FindAllStringSubmatch(cleaned, -1)
	if len(matches) == 0 {
		return
	}

	vars := make(map[string]string, len(matches))
	for _, m := range matches {
		if len(m) < 3 {
			continue
		}
		varName := strings.TrimSpace(m[1])
		rhs := strings.TrimSpace(m[2])
		// Skip full JSON objects or function calls
		if strings.HasPrefix(rhs, "{") || strings.HasPrefix(rhs, "[") || strings.Contains(rhs, "(") {
			continue
		}
		parts := strings.Split(rhs, "+")
		var sb strings.Builder
		valid := true
		for _, part := range parts {
			p := strings.TrimSpace(part)
			if p == "" {
				continue
			}
			if (strings.HasPrefix(p, `"`) && strings.HasSuffix(p, `"`)) ||
				(strings.HasPrefix(p, `'`) && strings.HasSuffix(p, `'`)) {
				sb.WriteString(p[1 : len(p)-1])
			} else if val, ok := vars[p]; ok {
				sb.WriteString(val)
			} else {
				valid = false
				break
			}
		}
		if valid && sb.Len() > 0 {
			vars[varName] = sb.String()
		}
	}

	for k, v := range vars {
		if !strings.HasPrefix(v, "http://") && !strings.HasPrefix(v, "https://") {
			continue
		}
		if !strings.HasPrefix(k, "quality_") && !strings.HasPrefix(k, "media_") {
			continue
		}
		if seenURLs[v] {
			continue
		}
		seenURLs[v] = true
		height := parseQualityHeight(k)
		if strings.Contains(v, "get_media") || strings.HasSuffix(v, ".json") {
			collectPornhubMediaDefinitions(ctx, client, refererURL, []pornhubMediaDef{{VideoURL: v, Remote: true}}, customHeaders, formats, seenURLs)
			continue
		}
		addPornhubFormat(formats, v, "", height, refererURL, customHeaders, false)
	}
}

func addPornhubFormat(
	formats *[]ExtractedFormat,
	streamURL string,
	formatHint string,
	height int,
	refererURL string,
	customHeaders map[string]string,
	isDefault bool,
) {
	lowerURL := strings.ToLower(streamURL)
	isHLS := strings.EqualFold(formatHint, "hls") || strings.Contains(lowerURL, ".m3u8")

	if height == 0 {
		height = inferHeightFromURL(streamURL)
	}
	qualityLabel := "HD"
	if height > 0 {
		qualityLabel = fmt.Sprintf("%dp", height)
	}

	hdrs := map[string]string{
		"Referer": refererURL,
	}
	for k, v := range customHeaders {
		if k != "" && v != "" {
			hdrs[k] = v
		}
	}

	protocol := "https"
	ext := "mp4"
	formatID := fmt.Sprintf("mp4-%s", qualityLabel)
	if isHLS {
		protocol = "m3u8_native"
		ext = "mp4"
		formatID = fmt.Sprintf("hls-%s", qualityLabel)
	}

	*formats = append(*formats, ExtractedFormat{
		FormatID:  formatID,
		URL:       streamURL,
		Ext:       ext,
		Protocol:  protocol,
		Quality:   qualityLabel,
		Height:    height,
		Headers:   hdrs,
		IsDefault: isDefault,
	})
}

// ---------------------------------------------------------------------------
// 2. XVIDEOS & XNXX EXTRACTOR (Modeled after yt_dlp/extractor/xvideos.py)
// ---------------------------------------------------------------------------

func extractXVideosOrXNXX(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	pageHTML, err := fetchSimpleWebpage(ctx, rawURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractXVideosOrXNXX: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	extractorName := "XVideos"
	if strings.Contains(strings.ToLower(rawURL), "xnxx") {
		extractorName = "XNXX"
	}

	title := ""
	if m := reXVideosTitle.FindStringSubmatch(pageHTML); len(m) == 3 {
		title = html.UnescapeString(m[2])
	}
	if title == "" {
		title = extractPageTitle(pageHTML)
	}
	title = cleanVideoTitle(title)

	thumb := ""
	if m := reXVideosThumb.FindStringSubmatch(pageHTML); len(m) == 3 {
		thumb = m[2]
	}

	var formats []ExtractedFormat
	hdrs := map[string]string{"Referer": rawURL}
	for k, v := range customHeaders {
		hdrs[k] = v
	}

	if m := reXVideosURLHigh.FindStringSubmatch(pageHTML); len(m) == 3 && m[2] != "" {
		h := inferHeightFromURL(m[2])
		if h == 0 {
			h = 720
		}
		formats = append(formats, ExtractedFormat{
			FormatID: "mp4-high",
			URL:      m[2],
			Ext:      "mp4",
			Protocol: "https",
			Quality:  fmt.Sprintf("%dp (High)", h),
			Height:   h,
			Headers:  hdrs,
		})
	}
	if m := reXVideosURLLow.FindStringSubmatch(pageHTML); len(m) == 3 && m[2] != "" {
		formats = append(formats, ExtractedFormat{
			FormatID: "mp4-low",
			URL:      m[2],
			Ext:      "mp4",
			Protocol: "https",
			Quality:  "360p (Low)",
			Height:   360,
			Headers:  hdrs,
		})
	}
	if m := reXVideosHLS.FindStringSubmatch(pageHTML); len(m) == 3 && m[2] != "" {
		formats = append(formats, ExtractedFormat{
			FormatID: "hls-master",
			URL:      m[2],
			Ext:      "mp4",
			Protocol: "m3u8_native",
			Quality:  "1080p (HLS)",
			Height:   1080,
			Headers:  hdrs,
		})
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no video formats found on %s page", extractorName)
	}

	sortExtractedFormats(formats)
	best := formats[0]
	filename := sanitizeVideoFilename(title, fmt.Sprintf("%dp", best.Height), "mp4")

	return &VideoExtractResult{
		Extractor:  extractorName,
		Title:      title,
		Filename:   filename,
		Thumbnail:  thumb,
		WebpageURL: rawURL,
		BestFormat: best,
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 3. SPANKBANG EXTRACTOR (Modeled after yt_dlp/extractor/spankbang.py)
// ---------------------------------------------------------------------------

func extractSpankBang(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	pageHTML, err := fetchSimpleWebpage(ctx, rawURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractSpankBang: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	title := cleanVideoTitle(extractPageTitle(pageHTML))
	thumb := ""
	if m := reOGImage.FindStringSubmatch(pageHTML); len(m) == 2 {
		thumb = html.UnescapeString(m[1])
	}

	var formats []ExtractedFormat
	hdrs := map[string]string{"Referer": rawURL}
	for k, v := range customHeaders {
		hdrs[k] = v
	}

	if m := reSpankBangStreamData.FindStringSubmatch(pageHTML); len(m) == 2 {
		rawJSON := strings.ReplaceAll(m[1], `'`, `"`)
		var data map[string]any
		if json.Unmarshal([]byte(rawJSON), &data) == nil {
			qualityMap := map[string]int{
				"4k":    2160,
				"2160p": 2160,
				"1080p": 1080,
				"720p":  720,
				"480p":  480,
				"320p":  320,
				"240p":  240,
				"main":  720,
				"m3u8":  1080,
			}
			for key, height := range qualityMap {
				val, ok := data[key]
				if !ok {
					continue
				}
				var urlStr string
				switch v := val.(type) {
				case string:
					urlStr = v
				case []any:
					if len(v) > 0 {
						if s, ok := v[0].(string); ok {
							urlStr = s
						}
					}
				}
				urlStr = strings.TrimSpace(urlStr)
				if urlStr == "" || !strings.HasPrefix(urlStr, "http") {
					continue
				}
				isHLS := key == "m3u8" || strings.Contains(urlStr, ".m3u8")
				proto := "https"
				if isHLS {
					proto = "m3u8_native"
				}
				formats = append(formats, ExtractedFormat{
					FormatID: key,
					URL:      urlStr,
					Ext:      "mp4",
					Protocol: proto,
					Quality:  fmt.Sprintf("%dp", height),
					Height:   height,
					Headers:  hdrs,
				})
			}
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no streams found on SpankBang page")
	}

	sortExtractedFormats(formats)
	best := formats[0]
	return &VideoExtractResult{
		Extractor:  "SpankBang",
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		Thumbnail:  thumb,
		WebpageURL: rawURL,
		BestFormat: best,
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 4. XHAMSTER EXTRACTOR (Modeled after yt_dlp/extractor/xhamster.py)
// ---------------------------------------------------------------------------

func extractXHamster(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	pageHTML, err := fetchSimpleWebpage(ctx, rawURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractXHamster: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	title := cleanVideoTitle(extractPageTitle(pageHTML))
	thumb := ""
	if m := reOGImage.FindStringSubmatch(pageHTML); len(m) == 2 {
		thumb = html.UnescapeString(m[1])
	}

	var formats []ExtractedFormat
	hdrs := map[string]string{"Referer": rawURL}
	for k, v := range customHeaders {
		hdrs[k] = v
	}

	if m := reXHamsterInitials.FindStringSubmatch(pageHTML); len(m) == 2 {
		var initials struct {
			VideoModel struct {
				Title    string `json:"title"`
				Duration int    `json:"duration"`
				ThumbURL string `json:"thumbURL"`
				Sources  struct {
					MP4 map[string]string `json:"mp4"`
				} `json:"sources"`
			} `json:"videoModel"`
		}
		if json.Unmarshal([]byte(m[1]), &initials) == nil {
			if initials.VideoModel.Title != "" {
				title = cleanVideoTitle(initials.VideoModel.Title)
			}
			if initials.VideoModel.ThumbURL != "" {
				thumb = initials.VideoModel.ThumbURL
			}
			for qKey, streamURL := range initials.VideoModel.Sources.MP4 {
				if !strings.HasPrefix(streamURL, "http") {
					continue
				}
				h := parseQualityHeight(qKey)
				if h == 0 {
					h = inferHeightFromURL(streamURL)
				}
				formats = append(formats, ExtractedFormat{
					FormatID: "mp4-" + qKey,
					URL:      streamURL,
					Ext:      "mp4",
					Protocol: "https",
					Quality:  fmt.Sprintf("%dp", h),
					Height:   h,
					Headers:  hdrs,
				})
			}
		}
	}

	if len(formats) == 0 {
		return extractGenericAdultVideo(ctx, rawURL, customHeaders)
	}

	sortExtractedFormats(formats)
	best := formats[0]
	return &VideoExtractResult{
		Extractor:  "xHamster",
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		Thumbnail:  thumb,
		WebpageURL: rawURL,
		BestFormat: best,
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 5. REDTUBE / YOUPORN / TUBE8 (MindGeek / Aylo Network)
// ---------------------------------------------------------------------------

func extractMindGeekSite(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	client, _ := newPornhubHTTPClient("pc")
	pageHTML, err := fetchPornhubWebpage(ctx, client, rawURL, "pc", customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractMindGeekSite: fetchPornhubWebpage failed: %v", err)
		return nil, err
	}

	title := cleanVideoTitle(extractPageTitle(pageHTML))
	thumb := ""
	if m := reOGImage.FindStringSubmatch(pageHTML); len(m) == 2 {
		thumb = html.UnescapeString(m[1])
	}

	var formats []ExtractedFormat
	seenURLs := make(map[string]bool)

	if matches := reMindGeekMediaDefs.FindAllStringSubmatch(pageHTML, -1); len(matches) > 0 {
		for _, m := range matches {
			var defs []pornhubMediaDef
			if json.Unmarshal([]byte(m[1]), &defs) == nil && len(defs) > 0 {
				collectPornhubMediaDefinitions(ctx, client, rawURL, defs, customHeaders, &formats, seenURLs)
			}
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no mediaDefinitions streams found on page")
	}

	sortExtractedFormats(formats)
	best := formats[0]
	host := "MindGeek"
	lower := strings.ToLower(rawURL)
	if strings.Contains(lower, "redtube") {
		host = "RedTube"
	} else if strings.Contains(lower, "youporn") {
		host = "YouPorn"
	} else if strings.Contains(lower, "tube8") {
		host = "Tube8"
	}

	return &VideoExtractResult{
		Extractor:  host,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		Thumbnail:  thumb,
		WebpageURL: rawURL,
		BestFormat: best,
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 6. EPORNER EXTRACTOR (Modeled after yt_dlp/extractor/eporner.py)
// ---------------------------------------------------------------------------

func encodeBase36(n uint64) string {
	if n == 0 {
		return "0"
	}
	const chars = "0123456789abcdefghijklmnopqrstuvwxyz"
	var buf [32]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = chars[n%36]
		n /= 36
	}
	return string(buf[i:])
}

func extractEporner(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	pageHTML, err := fetchSimpleWebpage(ctx, rawURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractEporner: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	title := cleanVideoTitle(extractPageTitle(pageHTML))
	var formats []ExtractedFormat
	hdrs := map[string]string{"Referer": rawURL}
	for k, v := range customHeaders {
		hdrs[k] = v
	}

	// Check direct /dload/ links first
	baseU, _ := url.Parse(rawURL)
	for _, m := range reEpornerDload.FindAllStringSubmatch(pageHTML, -1) {
		if len(m) < 3 {
			continue
		}
		rel, err := url.Parse(html.UnescapeString(m[1]))
		if err != nil {
			logger.Errorf("[Downloader] extractEporner: url.Parse failed: %v", err)
			continue
		}
		fullURL := baseU.ResolveReference(rel).String()
		h := inferHeightFromURL(m[2])
		if h == 0 {
			h = inferHeightFromURL(fullURL)
		}
		qLabel := "HD"
		if h > 0 {
			qLabel = fmt.Sprintf("%dp", h)
		}
		formats = append(formats, ExtractedFormat{
			FormatID: fmt.Sprintf("mp4-%s", qLabel),
			URL:      fullURL,
			Ext:      "mp4",
			Protocol: "https",
			Quality:  qLabel,
			Height:   h,
			Headers:  hdrs,
		})
	}

	// Also check Eporner's XHR JSON endpoint using base36 hash calculation (from eporner.py)
	if len(formats) == 0 {
		if m := reEpornerVidHash.FindStringSubmatch(pageHTML); len(m) == 3 {
			vid := m[1]
			rawHash := m[2]
			var hashBuilder strings.Builder
			for i := 0; i+8 <= 32; i += 8 {
				part, _ := strconv.ParseUint(rawHash[i:i+8], 16, 64)
				hashBuilder.WriteString(encodeBase36(part))
			}
			xhrURL := fmt.Sprintf("https://www.eporner.com/xhr/video/%s?hash=%s&device=generic&domain=www.eporner.com&fallback=false", vid, hashBuilder.String())
			if xhrJSON, xErr := fetchSimpleWebpage(ctx, xhrURL, hdrs); xErr == nil {
				var parsed struct {
					Sources struct {
						MP4 map[string]struct {
							Src string `json:"src"`
						} `json:"mp4"`
					} `json:"sources"`
				}
				if json.Unmarshal([]byte(xhrJSON), &parsed) == nil {
					for qLabel, srcObj := range parsed.Sources.MP4 {
						if srcObj.Src != "" {
							h := parseQualityHeight(qLabel)
							formats = append(formats, ExtractedFormat{
								FormatID: "mp4-" + qLabel,
								URL:      srcObj.Src,
								Ext:      "mp4",
								Protocol: "https",
								Quality:  fmt.Sprintf("%dp", h),
								Height:   h,
								Headers:  hdrs,
							})
						}
					}
				}
			}
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no video formats found on Eporner page")
	}

	sortExtractedFormats(formats)
	best := formats[0]
	return &VideoExtractResult{
		Extractor:  "Eporner",
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		WebpageURL: rawURL,
		BestFormat: best,
		Formats:    formats,
	}, nil
}

// ---------------------------------------------------------------------------
// 7. GENERIC ADULT VIDEO EXTRACTOR & YT-DLP FALLBACK
// ---------------------------------------------------------------------------

func extractGenericAdultVideo(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	pageHTML, err := fetchSimpleWebpage(ctx, rawURL, customHeaders)
	if err != nil {
		logger.Errorf("[Downloader] extractGenericAdultVideo: fetchSimpleWebpage failed: %v", err)
		return nil, err
	}

	title := cleanVideoTitle(extractPageTitle(pageHTML))
	thumb := ""
	if m := reOGImage.FindStringSubmatch(pageHTML); len(m) == 2 {
		thumb = html.UnescapeString(m[1])
	}

	hdrs := map[string]string{"Referer": rawURL}
	for k, v := range customHeaders {
		hdrs[k] = v
	}

	var formats []ExtractedFormat
	seen := make(map[string]bool)

	addCandidate := func(rawStream string) {
		unescaped := strings.ReplaceAll(html.UnescapeString(strings.TrimSpace(rawStream)), `\/`, `/`)
		if !strings.HasPrefix(unescaped, "http://") && !strings.HasPrefix(unescaped, "https://") {
			return
		}
		if seen[unescaped] {
			return
		}
		seen[unescaped] = true
		h := inferHeightFromURL(unescaped)
		if h == 0 {
			h = 720
		}
		isHLS := strings.Contains(strings.ToLower(unescaped), ".m3u8")
		proto := "https"
		if isHLS {
			proto = "m3u8_native"
		}
		formats = append(formats, ExtractedFormat{
			FormatID: fmt.Sprintf("stream-%dp", h),
			URL:      unescaped,
			Ext:      "mp4",
			Protocol: proto,
			Quality:  fmt.Sprintf("%dp", h),
			Height:   h,
			Headers:  hdrs,
		})
	}

	if m := reMotherlessFileURL.FindStringSubmatch(pageHTML); len(m) == 2 {
		addCandidate(m[1])
	}
	for _, m := range reGenericVideoSrc.FindAllStringSubmatch(pageHTML, -1) {
		if len(m) >= 2 {
			addCandidate(m[1])
		}
	}
	for _, m := range reGenericJSONStream.FindAllStringSubmatch(pageHTML, -1) {
		if len(m) >= 2 {
			addCandidate(m[1])
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no direct media streams found on page")
	}

	sortExtractedFormats(formats)
	best := formats[0]
	u, _ := url.Parse(rawURL)
	extractorName := "AdultSite"
	if u != nil && u.Hostname() != "" {
		extractorName = strings.TrimPrefix(u.Hostname(), "www.")
	}

	return &VideoExtractResult{
		Extractor:  extractorName,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		Thumbnail:  thumb,
		WebpageURL: rawURL,
		BestFormat: best,
		Formats:    formats,
	}, nil
}

type ytDlpFormatDump struct {
	FormatID    string            `json:"format_id"`
	URL         string            `json:"url"`
	Ext         string            `json:"ext"`
	Protocol    string            `json:"protocol"`
	Height      int               `json:"height"`
	Width       int               `json:"width"`
	Filesize    int64             `json:"filesize"`
	VCodec      string            `json:"vcodec"`
	ACodec      string            `json:"acodec"`
	HTTPHeaders map[string]string `json:"http_headers"`
}

type ytDlpDump struct {
	ID         string            `json:"id"`
	Title      string            `json:"title"`
	Thumbnail  string            `json:"thumbnail"`
	Duration   float64           `json:"duration"`
	Extractor  string            `json:"extractor_key"`
	WebpageURL string            `json:"webpage_url"`
	URL        string            `json:"url"`
	Ext        string            `json:"ext"`
	Height     int               `json:"height"`
	Protocol   string            `json:"protocol"`
	Formats    []ytDlpFormatDump `json:"formats"`
}

// tryYtDlpBinaryFallback checks if the `yt-dlp` CLI binary is installed on the host and runs `yt-dlp --dump-json` if available.
func tryYtDlpBinaryFallback(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	trimmedURL, err := validateYtDlpURL(rawURL)
	if err != nil {
		return nil, err
	}
	dump, err := runYtDlpDumpJSON(ctx, trimmedURL, customHeaders)
	if err != nil {
		return nil, err
	}
	formats, err := selectYtDlpFormats(dump)
	if err != nil {
		return nil, err
	}
	return buildYtDlpExtractResult(rawURL, dump, formats), nil
}

func validateYtDlpURL(rawURL string) (string, error) {
	trimmedURL := strings.TrimSpace(rawURL)
	if strings.HasPrefix(trimmedURL, "-") {
		return "", fmt.Errorf("invalid URL parameter: must not start with dash")
	}
	parsedURL, err := url.Parse(trimmedURL)
	if err != nil || (parsedURL.Scheme != "http" && parsedURL.Scheme != "https") {
		return "", fmt.Errorf("invalid URL scheme for yt-dlp fallback (only http and https permitted)")
	}
	return trimmedURL, nil
}

func buildYtDlpArgs(trimmedURL string, customHeaders map[string]string) []string {
	args := []string{"--dump-json", "--no-playlist", "--no-warnings"}
	for k, v := range customHeaders {
		kClean := strings.TrimSpace(k)
		vClean := strings.TrimSpace(v)
		if kClean != "" && vClean != "" && !strings.ContainsAny(kClean, "\r\n:") && !strings.ContainsAny(vClean, "\r\n") {
			args = append(args, "--add-header", fmt.Sprintf("%s:%s", kClean, vClean))
		}
	}
	return append(args, "--", trimmedURL)
}

func runYtDlpDumpJSON(ctx context.Context, trimmedURL string, customHeaders map[string]string) (*ytDlpDump, error) {
	ytDlpPath, err := exec.LookPath("yt-dlp")
	if err != nil {
		logger.Errorf("[Downloader] tryYtDlpBinaryFallback: exec.LookPath failed: %v", err)
		return nil, err
	}
	cmdCtx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	cmd := exec.CommandContext(cmdCtx, ytDlpPath, buildYtDlpArgs(trimmedURL, customHeaders)...)
	var out bytes.Buffer
	cmd.Stdout = &out
	if err := cmd.Run(); err != nil {
		logger.Errorf("[Downloader] tryYtDlpBinaryFallback: cmd.Run failed: %v", err)
		return nil, err
	}
	var dump ytDlpDump
	if err := json.Unmarshal(out.Bytes(), &dump); err != nil {
		logger.Errorf("[Downloader] tryYtDlpBinaryFallback: json.Unmarshal failed: %v", err)
		return nil, err
	}
	return &dump, nil
}

func convertYtDlpFormat(f ytDlpFormatDump) (ExtractedFormat, bool, bool) {
	if f.URL == "" || (f.Ext != "mp4" && !strings.Contains(f.Protocol, "m3u8")) {
		return ExtractedFormat{}, false, false
	}
	qLabel := "HD"
	if f.Height > 0 {
		qLabel = fmt.Sprintf("%dp", f.Height)
	}
	proto := "https"
	if strings.Contains(f.Protocol, "m3u8") || strings.Contains(f.URL, ".m3u8") {
		proto = "m3u8_native"
	}
	item := ExtractedFormat{
		FormatID: f.FormatID, URL: f.URL, Ext: "mp4", Protocol: proto,
		Quality: qLabel, Height: f.Height, Width: f.Width, Filesize: f.Filesize, Headers: f.HTTPHeaders,
	}
	return item, f.VCodec != "none" && f.ACodec != "none", f.VCodec != "none"
}

func selectYtDlpFormats(dump *ytDlpDump) ([]ExtractedFormat, error) {
	var muxed, videoOnly []ExtractedFormat
	for _, f := range dump.Formats {
		item, isMuxed, hasVideo := convertYtDlpFormat(f)
		if !hasVideo {
			continue
		}
		if isMuxed {
			muxed = append(muxed, item)
		} else {
			videoOnly = append(videoOnly, item)
		}
	}
	formats := muxed
	if len(formats) == 0 {
		formats = videoOnly
	}
	if len(formats) == 0 && dump.URL != "" {
		formats = append(formats, ExtractedFormat{
			FormatID: "best", URL: dump.URL, Ext: "mp4", Protocol: dump.Protocol,
			Quality: fmt.Sprintf("%dp", dump.Height), Height: dump.Height,
		})
	}
	if len(formats) == 0 {
		return nil, fmt.Errorf("yt-dlp returned no playable formats")
	}
	return formats, nil
}

func buildYtDlpExtractResult(rawURL string, dump *ytDlpDump, formats []ExtractedFormat) *VideoExtractResult {
	sortExtractedFormats(formats)
	best := formats[0]
	title := cleanVideoTitle(dump.Title)
	logger.Infof("[Extractor] Resolved %s via yt-dlp fallback (%d formats)", rawURL, len(formats))
	return &VideoExtractResult{
		Extractor:  dump.Extractor,
		VideoID:    dump.ID,
		Title:      title,
		Filename:   sanitizeVideoFilename(title, best.Quality, "mp4"),
		Thumbnail:  dump.Thumbnail,
		Duration:   int(dump.Duration),
		WebpageURL: dump.WebpageURL,
		BestFormat: best,
		Formats:    formats,
	}
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func fetchSimpleWebpage(ctx context.Context, targetURL string, customHeaders map[string]string) (string, error) {
	client, _ := newPornhubHTTPClient("pc")
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
	if err != nil {
		logger.Errorf("[Downloader] fetchSimpleWebpage: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	applyRequestHeaders(req, customHeaders)
	// Preserve user-supplied cookies and never leak Pornhub cookies to third-party hosts.
	if req.Header.Get("Cookie") == "" && strings.Contains(strings.ToLower(targetURL), "pornhub.") {
		req.Header.Set("Cookie", "age_verified=1; accessAgeDisclaimerPH=1; accessPH=1; platform=pc")
	}

	resp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[Downloader] fetchSimpleWebpage: client.Do failed: %v", err)
		return "", err
	}
	defer resp.Body.Close()
	b, err := io.ReadAll(io.LimitReader(resp.Body, 8*1024*1024))
	if err != nil {
		logger.Errorf("[Downloader] fetchSimpleWebpage: io.ReadAll failed: %v", err)
		return "", err
	}
	return string(b), nil
}

func sortExtractedFormats(formats []ExtractedFormat) {
	sort.SliceStable(formats, func(i, j int) bool {
		// Prefer higher resolution first; on tie, prefer direct HTTPS MP4 over HLS m3u8 so multi-segment Range works natively
		if formats[i].Height != formats[j].Height {
			return formats[i].Height > formats[j].Height
		}
		if formats[i].Protocol != formats[j].Protocol {
			return formats[i].Protocol == "https"
		}
		return formats[i].IsDefault
	})
}

func parseQualityHeight(q any) int {
	switch v := q.(type) {
	case int:
		return v
	case float64:
		return int(v)
	case string:
		if m := reQualityNumber.FindStringSubmatch(v); len(m) == 2 {
			n, _ := strconv.Atoi(m[1])
			return n
		}
	case []any:
		best := 0
		for _, item := range v {
			if h := parseQualityHeight(item); h > best {
				best = h
			}
		}
		return best
	}
	return 0
}

func parseAnyInt(v any) int {
	switch x := v.(type) {
	case int:
		return x
	case float64:
		return int(x)
	case string:
		n, _ := strconv.Atoi(strings.TrimSpace(x))
		return n
	}
	return 0
}

func inferHeightFromURL(u string) int {
	if m := reURLResolution.FindStringSubmatch(u); len(m) == 2 {
		n, _ := strconv.Atoi(m[1])
		return n
	}
	return 0
}

func extractPageTitle(pageHTML string) string {
	if m := reOGTitle.FindStringSubmatch(pageHTML); len(m) == 2 {
		return html.UnescapeString(strings.TrimSpace(m[1]))
	}
	if m := reHTMLTitle.FindStringSubmatch(pageHTML); len(m) == 2 {
		return html.UnescapeString(strings.TrimSpace(m[1]))
	}
	return ""
}

func cleanVideoTitle(raw string) string {
	s := strings.TrimSpace(html.UnescapeString(raw))
	suffixes := []string{
		" - Pornhub.com", " - Pornhub", " - XVIDEOS.COM", " - XNXX.COM",
		" - xHamster.com", " - SpankBang", " - RedTube.com", " - YouPorn.com",
		" - EPORNER", " - Tube8.com",
	}
	for _, suf := range suffixes {
		if len(s) > len(suf) && strings.EqualFold(s[len(s)-len(suf):], suf) {
			s = strings.TrimSpace(s[:len(s)-len(suf)])
		}
	}
	return s
}

func sanitizeVideoFilename(title, quality, ext string) string {
	clean := strings.TrimSpace(title)
	if clean == "" {
		clean = fmt.Sprintf("video_%d", time.Now().Unix())
	}
	clean = reInvalidFilenameChars.ReplaceAllString(clean, "_")
	clean = strings.Trim(clean, ". _")
	if len(clean) > 140 {
		clean = clean[:140]
	}
	if quality != "" && !strings.Contains(strings.ToLower(clean), strings.ToLower(quality)) {
		clean = fmt.Sprintf("%s [%s]", clean, quality)
	}
	ext = strings.TrimPrefix(strings.ToLower(strings.TrimSpace(ext)), ".")
	if ext == "" {
		ext = "mp4"
	}
	if strings.ToLower(filepath.Ext(clean)) != "."+ext {
		clean = clean + "." + ext
	}
	return clean
}
