package automotion

import (
	"strings"

	"uploaderplus/internal/host_regiester"
)

// resolveDefaultAccountTitle returns accountTitle if non-empty, or looks up the first
// configured account title for hostName in host.json (falling back to "<host> upload").
func resolveDefaultAccountTitle(hostName, accountTitle string) string {
	acc := strings.TrimSpace(accountTitle)
	if acc != "" {
		return acc
	}
	h := strings.ToLower(strings.TrimSpace(hostName))
	if h == "" {
		h = DefaultHost
	}

	if uploads, err := host_regiester.GetHostUploads(h); err == nil && len(uploads) > 0 {
		for _, u := range uploads {
			if title := strings.TrimSpace(u.Title); title != "" {
				return title
			}
		}
	}
	return h + " upload"
}
