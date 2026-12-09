package cache

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"

	"uploaderplus/internal/config"
)

var canonicalHostAliases = map[string]string{
	"googledrive":       "google_drive",
	"one_drive":         "onedrive",
	"r2":                "cloudflare_r2",
	"s3_r2":             "cloudflare_r2",
	"akamai":            "netstorage",
	"akamai_netstorage": "netstorage",
	"aws_s3":            "s3",
	"proton_drive":      "protondrive",
	"proton":            "protondrive",
	"storj_dcs":         "storj",
	"mega_nz":           "mega",
}

func canonicalHostName(hostname string) string {
	h := strings.ToLower(strings.TrimSpace(hostname))
	if canonical, found := canonicalHostAliases[h]; found {
		return canonical
	}
	return h
}

func normalizeCacheFolderID(folderID string) string {
	f := strings.TrimSpace(folderID)
	if f == "" || f == "/" || f == "0" || strings.EqualFold(f, "root") {
		return "__root__"
	}
	return f
}

func accountCacheIdentityFromConfig(cfg *config.UploadConfig) (string, string) {
	if cfg == nil {
		return "default", ""
	}
	title := strings.ToLower(strings.TrimSpace(cfg.Title))
	raw := strings.Join([]string{
		title,
		strings.TrimSpace(cfg.APIKey),
		strings.TrimSpace(cfg.Username),
		strings.TrimSpace(cfg.Pass),
		strings.TrimSpace(cfg.RefreshToken),
		strings.TrimSpace(cfg.ClientID),
		strings.TrimSpace(cfg.RootFolderID),
		strings.TrimSpace(cfg.ShareID),
		strings.TrimSpace(cfg.DeviceID),
		strings.TrimSpace(cfg.Cookie),
	}, "|")
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:12]), title
}

// AccountCacheIdentityFromConfig returns cache identity from config.
func AccountCacheIdentityFromConfig(cfg *config.UploadConfig) (string, string) {
	return accountCacheIdentityFromConfig(cfg)
}

func accountCacheIdentityFromRaw(title, credKey string) (string, string) {
	cleanTitle := strings.ToLower(strings.TrimSpace(title))
	sum := sha256.Sum256([]byte(cleanTitle + "|" + strings.TrimSpace(credKey)))
	return hex.EncodeToString(sum[:12]), cleanTitle
}

// AccountCacheIdentityFromRaw returns cache identity from title and credKey.
func AccountCacheIdentityFromRaw(title, credKey string) (string, string) {
	return accountCacheIdentityFromRaw(title, credKey)
}

func buildHostListCacheKey(hostname, accountID, folderID string) string {
	return fmt.Sprintf("%s::%s::%s", canonicalHostName(hostname), accountID, normalizeCacheFolderID(folderID))
}

func isBypassCache(noCache []bool) bool {
	return len(noCache) > 0 && noCache[0]
}

// IsBypassCache returns true if bypass flag is set.
func IsBypassCache(noCache []bool) bool {
	return isBypassCache(noCache)
}
