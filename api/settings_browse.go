package api

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"

	"uploaderplus/internal/config"
	sockr "uploaderplus/pkg/sockr"
)

const (
	browseDrivesSentinel    = "__drives__"
	maxBrowseEntries        = 2000
	maxAutocompleteEntries  = 60
)

type browseDirEntry struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

type browseShortcut struct {
	Label string `json:"label"`
	Path  string `json:"path"`
	Kind  string `json:"kind"`
}

type browseDirResult struct {
	Current      string
	Parent       string
	IsDrivesRoot bool
	Roots        []browseDirEntry
	Shortcuts    []browseShortcut
	Ancestors    []browseDirEntry
	Entries      []browseDirEntry
}

func isExistingDir(p string) bool {
	if p == "" {
		return false
	}
	info, err := os.Stat(p)
	return err == nil && info.IsDir()
}

func listOSDriveRoots() []browseDirEntry {
	if runtime.GOOS != "windows" {
		return []browseDirEntry{{Name: "/", Path: "/"}}
	}
	roots := make([]browseDirEntry, 0, 8)
	for ch := byte('A'); ch <= byte('Z'); ch++ {
		drive := fmt.Sprintf("%c:\\", ch)
		if isExistingDir(drive) {
			roots = append(roots, browseDirEntry{Name: drive, Path: drive})
		}
	}
	return roots
}

func canonicalizeDirPath(abs string) string {
	clean := filepath.Clean(strings.TrimSpace(abs))
	if clean == "" {
		return ""
	}
	if realPath, err := filepath.EvalSymlinks(clean); err == nil && realPath != "" {
		clean = filepath.Clean(realPath)
	}
	if runtime.GOOS == "windows" && len(clean) >= 2 && clean[1] == ':' && clean[0] >= 'a' && clean[0] <= 'z' {
		clean = strings.ToUpper(clean[:1]) + clean[1:]
	}
	return clean
}

func appendUniqueShortcut(out []browseShortcut, seen map[string]bool, label, path, kind string) []browseShortcut {
	clean := canonicalizeDirPath(path)
	key := strings.ToLower(clean)
	if clean == "" || seen[key] || !isExistingDir(clean) {
		return out
	}
	seen[key] = true
	return append(out, browseShortcut{Label: label, Path: clean, Kind: kind})
}

func buildBrowseShortcuts() []browseShortcut {
	out := make([]browseShortcut, 0, 4)
	seen := make(map[string]bool, 4)
	out = appendUniqueShortcut(out, seen, "Current Download Dir", config.GetDownloadDir(), "current")
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		out = appendUniqueShortcut(out, seen, "Home", home, "home")
		out = appendUniqueShortcut(out, seen, "Desktop", filepath.Join(home, "Desktop"), "desktop")
		out = appendUniqueShortcut(out, seen, "Downloads", filepath.Join(home, "Downloads"), "downloads")
	}
	return out
}

func findExistingAncestor(p string) string {
	cur := filepath.Clean(strings.TrimSpace(p))
	if !filepath.IsAbs(cur) {
		return ""
	}
	for cur != "" && cur != "." {
		if isExistingDir(cur) {
			return canonicalizeDirPath(cur)
		}
		parent := filepath.Dir(cur)
		if parent == cur {
			break
		}
		cur = parent
	}
	return ""
}

func resolveInitialBrowsePath(raw string) string {
	candidates := []string{strings.TrimSpace(raw), config.GetDownloadDir()}
	if home, err := os.UserHomeDir(); err == nil {
		candidates = append(candidates, home)
	}
	for _, cand := range candidates {
		if cand == "" {
			continue
		}
		if hit := findExistingAncestor(cand); hit != "" {
			return hit
		}
	}
	if runtime.GOOS == "windows" {
		return `C:\`
	}
	return "/"
}

func computeBrowseParent(absPath string) string {
	clean := filepath.Clean(absPath)
	parent := filepath.Dir(clean)
	if parent == clean {
		if runtime.GOOS == "windows" {
			return browseDrivesSentinel
		}
		return ""
	}
	return parent
}

func buildBrowseAncestors(absPath string) []browseDirEntry {
	cur := filepath.Clean(absPath)
	chain := make([]browseDirEntry, 0, 8)
	for cur != "" && cur != "." {
		parent := filepath.Dir(cur)
		name := filepath.Base(cur)
		if parent == cur {
			name = cur
		}
		chain = append(chain, browseDirEntry{Name: name, Path: cur})
		if parent == cur {
			break
		}
		cur = parent
	}
	for i, j := 0, len(chain)-1; i < j; i, j = i+1, j-1 {
		chain[i], chain[j] = chain[j], chain[i]
	}
	return chain
}

func shouldSkipBrowseDir(name string, showHidden bool) bool {
	if name == "" {
		return true
	}
	if !showHidden && strings.HasPrefix(name, ".") {
		return true
	}
	switch strings.ToLower(name) {
	case "$recycle.bin", "system volume information", "recovery", "config.msi":
		return true
	default:
		return false
	}
}

func readChildDirs(absPath string, showHidden bool) ([]browseDirEntry, error) {
	dirEntries, err := os.ReadDir(absPath)
	if err != nil {
		return nil, err
	}
	entries := make([]browseDirEntry, 0, len(dirEntries))
	for _, entry := range dirEntries {
		if !entry.IsDir() || shouldSkipBrowseDir(entry.Name(), showHidden) {
			continue
		}
		entries = append(entries, browseDirEntry{
			Name: entry.Name(),
			Path: filepath.Join(absPath, entry.Name()),
		})
		if len(entries) >= maxBrowseEntries {
			break
		}
	}
	sort.Slice(entries, func(i, j int) bool {
		return strings.ToLower(entries[i].Name) < strings.ToLower(entries[j].Name)
	})
	return entries, nil
}

func resolveTargetBrowsePath(rawPath string) (string, error) {
	trimmed := strings.TrimSpace(rawPath)
	if trimmed == "" {
		return resolveInitialBrowsePath(""), nil
	}
	if len(trimmed) == 2 && trimmed[1] == ':' {
		trimmed += `\`
	}
	abs, err := filepath.Abs(trimmed)
	if err != nil {
		return "", fmt.Errorf("invalid path %q: %w", trimmed, err)
	}
	if !isExistingDir(abs) {
		return "", fmt.Errorf("directory does not exist: %s", abs)
	}
	return canonicalizeDirPath(abs), nil
}

func browseLocalDirs(rawPath string, showHidden bool) (*browseDirResult, error) {
	roots := listOSDriveRoots()
	shortcuts := buildBrowseShortcuts()
	if strings.TrimSpace(rawPath) == browseDrivesSentinel {
		return &browseDirResult{
			Current: browseDrivesSentinel, IsDrivesRoot: true,
			Roots: roots, Shortcuts: shortcuts, Entries: roots,
		}, nil
	}
	target, err := resolveTargetBrowsePath(rawPath)
	if err != nil {
		return nil, err
	}
	entries, err := readChildDirs(target, showHidden)
	if err != nil {
		return nil, fmt.Errorf("cannot open %s: %w", target, err)
	}
	return &browseDirResult{
		Current: target, Parent: computeBrowseParent(target),
		Roots: roots, Shortcuts: shortcuts, Ancestors: buildBrowseAncestors(target), Entries: entries,
	}, nil
}

func handleSettingsBrowseDirs(c *sockr.Ctx) {
	rawPath := sockr.PayloadAs[string](c.Payload, "path")
	showHidden := sockr.PayloadAs[bool](c.Payload, "show_hidden")
	allowFallback := sockr.PayloadAs[bool](c.Payload, "fallback")
	target := rawPath
	if allowFallback && strings.TrimSpace(rawPath) != "" {
		target = resolveInitialBrowsePath(rawPath)
	}
	res, err := browseLocalDirs(target, showHidden)
	if err != nil && allowFallback {
		res, err = browseLocalDirs("", showHidden)
	}
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	writeBrowseDirsOK(c, res)
}

func writeBrowseDirsOK(c *sockr.Ctx, res *browseDirResult) {
	c.Write(sockr.Msg{
		"status":         "ok",
		"current":        res.Current,
		"parent":         res.Parent,
		"is_drives_root": res.IsDrivesRoot,
		"roots":          res.Roots,
		"shortcuts":      res.Shortcuts,
		"ancestors":      res.Ancestors,
		"entries":        res.Entries,
	})
}

func splitAutocompleteQuery(raw string) (dir, prefix string) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed == browseDrivesSentinel {
		return "", ""
	}
	if len(trimmed) == 2 && trimmed[1] == ':' {
		return trimmed + `\`, ""
	}
	last := trimmed[len(trimmed)-1]
	if last == '/' || last == '\\' {
		return filepath.Clean(trimmed), ""
	}
	parent, base := filepath.Split(trimmed)
	if parent == "" {
		return "", strings.ToLower(base)
	}
	return filepath.Clean(parent), strings.ToLower(base)
}

func filterCompletionEntries(candidates []browseDirEntry, prefix string) []browseDirEntry {
	if prefix == "" {
		if len(candidates) > maxAutocompleteEntries {
			return candidates[:maxAutocompleteEntries]
		}
		return candidates
	}
	starts := make([]browseDirEntry, 0, 16)
	contains := make([]browseDirEntry, 0, 16)
	for _, entry := range candidates {
		low := strings.ToLower(entry.Name)
		if strings.HasPrefix(low, prefix) {
			starts = append(starts, entry)
		} else if strings.Contains(low, prefix) {
			contains = append(contains, entry)
		}
	}
	merged := append(starts, contains...)
	if len(merged) > maxAutocompleteEntries {
		return merged[:maxAutocompleteEntries]
	}
	return merged
}

func completeLocalDirs(rawPath string, showHidden bool) []browseDirEntry {
	dir, prefix := splitAutocompleteQuery(rawPath)
	if dir == "" {
		return filterCompletionEntries(listOSDriveRoots(), prefix)
	}
	if !isExistingDir(dir) {
		return []browseDirEntry{}
	}
	entries, err := readChildDirs(dir, showHidden)
	if err != nil {
		return []browseDirEntry{}
	}
	return filterCompletionEntries(entries, prefix)
}

func handleSettingsBrowseComplete(c *sockr.Ctx) {
	rawPath := sockr.PayloadAs[string](c.Payload, "path")
	showHidden := sockr.PayloadAs[bool](c.Payload, "show_hidden")
	entries := completeLocalDirs(rawPath, showHidden)
	c.Write(sockr.Msg{"status": "ok", "entries": entries})
}

func validateNewFolderName(name string) (string, error) {
	clean := strings.TrimSpace(name)
	if clean == "" || clean == "." || clean == ".." {
		return "", fmt.Errorf("folder name cannot be empty")
	}
	if strings.ContainsAny(clean, `/\`) {
		return "", fmt.Errorf("folder name cannot contain path separators")
	}
	return clean, nil
}

func browseMakeDir(parent, name string) (string, error) {
	cleanParent := filepath.Clean(strings.TrimSpace(parent))
	if cleanParent == "" || cleanParent == browseDrivesSentinel || !isExistingDir(cleanParent) {
		return "", fmt.Errorf("parent directory does not exist")
	}
	cleanName, err := validateNewFolderName(name)
	if err != nil {
		return "", err
	}
	target := filepath.Join(cleanParent, cleanName)
	if err := os.MkdirAll(target, 0755); err != nil {
		return "", fmt.Errorf("failed to create folder: %w", err)
	}
	return target, nil
}

func handleSettingsBrowseMkdir(c *sockr.Ctx) {
	parent := sockr.PayloadAs[string](c.Payload, "parent")
	name := sockr.PayloadAs[string](c.Payload, "name")
	created, err := browseMakeDir(parent, name)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{"status": "ok", "path": created})
}
