package http

import (
	"context"
	"fmt"
	"html"
	"regexp"
)

var (
	// Instagram Reel / Post / TV (modeled after yt_dlp/extractor/instagram.py)
	reInstagramShortcode = regexp.MustCompile(`(?i)instagram\.com/(?:[^/]+/)?(?:p|reel|reels|tv)/([A-Za-z0-9_-]+)`)
	reInstagramVideoURL  = regexp.MustCompile(`(?i)["']video_url["']\s*:\s*["'](https?:[^"']+)["']`)
)

// extractInstagram extracts playable video streams from an Instagram post, reel, or TV URL.
func extractInstagram(ctx context.Context, rawURL string, customHeaders map[string]string) (*VideoExtractResult, error) {
	shortcode := extractInstagramShortcode(rawURL)
	urlsToTry := instagramCandidateURLs(rawURL, shortcode)

	var formats []ExtractedFormat
	seen := make(map[string]bool)
	var title, thumb string

	for _, u := range urlsToTry {
		pageHTML, err := fetchSimpleWebpage(ctx, u, customHeaders)
		if err != nil || pageHTML == "" {
			continue
		}
		title, thumb = extractInstagramPageMetadata(pageHTML, title, thumb)
		formats = appendInstagramFormats(pageHTML, seen, formats)
		if len(formats) > 0 {
			break
		}
	}

	if len(formats) == 0 {
		return nil, fmt.Errorf("no Instagram video streams found")
	}
	return buildInstagramExtractResult(rawURL, shortcode, title, thumb, formats), nil
}

func extractInstagramShortcode(rawURL string) string {
	if m := reInstagramShortcode.FindStringSubmatch(rawURL); len(m) == 2 {
		return m[1]
	}
	return ""
}

func instagramCandidateURLs(rawURL, shortcode string) []string {
	urls := []string{rawURL}
	if shortcode != "" {
		urls = append([]string{fmt.Sprintf("https://www.instagram.com/p/%s/embed/captioned/", shortcode)}, urls...)
	}
	return urls
}

func extractInstagramPageMetadata(pageHTML, title, thumb string) (string, string) {
	if title == "" {
		title = cleanVideoTitle(extractPageTitle(pageHTML))
	}
	if thumb == "" {
		if m := reOGImage.FindStringSubmatch(pageHTML); len(m) == 2 {
			thumb = html.UnescapeString(m[1])
		}
	}
	return title, thumb
}

func appendInstagramFormats(pageHTML string, seen map[string]bool, formats []ExtractedFormat) []ExtractedFormat {
	for _, m := range reInstagramVideoURL.FindAllStringSubmatch(pageHTML, -1) {
		if len(m) != 2 {
			continue
		}
		vURL := unescapeJSONStringURL(m[1])
		if vURL == "" || seen[vURL] {
			continue
		}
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
	return formats
}

func buildInstagramExtractResult(rawURL, shortcode, title, thumb string, formats []ExtractedFormat) *VideoExtractResult {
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
	}
}
