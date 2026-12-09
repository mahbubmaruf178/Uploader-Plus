package engine

import (
	"encoding/base32"
	"encoding/hex"
	"net/url"
	"strings"
)

// extractMagnetDisplayName attempts to parse the display name (dn parameter) from a magnet URI.
func extractMagnetDisplayName(magnetURI string) string {
	trimmed := strings.TrimSpace(magnetURI)
	if u, err := url.Parse(trimmed); err == nil {
		if dn := strings.TrimSpace(u.Query().Get("dn")); dn != "" {
			return dn
		}
	}
	// Fallback extraction in case url.Parse fails on unescaped characters in magnet URI
	if idx := strings.Index(trimmed, "dn="); idx != -1 {
		rest := trimmed[idx+3:]
		if end := strings.Index(rest, "&"); end != -1 {
			rest = rest[:end]
		}
		if unescaped, err := url.QueryUnescape(rest); err == nil && strings.TrimSpace(unescaped) != "" {
			return strings.TrimSpace(unescaped)
		}
		return strings.TrimSpace(rest)
	}
	return ""
}

// extractMagnetInfoHash extracts the BitTorrent info hash (urn:btih:...) from a magnet URI,
// normalizing 32-char Base32 infohashes to lowercase 40-char hex so they match anacrolix/torrent InfoHash.
func extractMagnetInfoHash(magnetURI string) string {
	trimmed := strings.TrimSpace(magnetURI)
	lower := strings.ToLower(trimmed)
	if idx := strings.Index(lower, "urn:btih:"); idx != -1 {
		rest := trimmed[idx+9:]
		if end := strings.IndexAny(rest, "& /?#"); end != -1 {
			rest = rest[:end]
		}
		rest = strings.TrimSpace(rest)
		if len(rest) == 32 {
			if decoded, err := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(strings.ToUpper(rest)); err == nil && len(decoded) == 20 {
				return hex.EncodeToString(decoded)
			}
		}
		return strings.ToLower(rest)
	}
	return ""
}
