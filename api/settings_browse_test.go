package api

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBrowseLocalDirs_ListsSortedAndFiltersHidden(t *testing.T) {
	root := t.TempDir()
	for _, name := range []string{"zeta", "Alpha", ".hidden"} {
		if err := os.Mkdir(filepath.Join(root, name), 0755); err != nil {
			t.Fatalf("mkdir %s failed: %v", name, err)
		}
	}
	_ = os.WriteFile(filepath.Join(root, "ignored.txt"), []byte("x"), 0644)
	res, err := browseLocalDirs(root, false)
	if err != nil || len(res.Entries) != 2 || res.Entries[0].Name != "Alpha" || res.Entries[1].Name != "zeta" {
		t.Fatalf("unexpected visible entries: res=%+v err=%v", res, err)
	}
	resHidden, err := browseLocalDirs(root, true)
	if err != nil || len(resHidden.Entries) != 3 {
		t.Fatalf("expected 3 entries with showHidden=true, got %+v err=%v", resHidden, err)
	}
	if len(res.Ancestors) == 0 || res.Ancestors[len(res.Ancestors)-1].Path != filepath.Clean(root) {
		t.Fatalf("expected ancestor chain ending at %s, got %+v", root, res.Ancestors)
	}
}

func TestCompleteLocalDirs_MatchesPrefixAndTrailingSep(t *testing.T) {
	root := t.TempDir()
	for _, name := range []string{"findAverageGo", "fizzBuzz", "other"} {
		if err := os.Mkdir(filepath.Join(root, name), 0755); err != nil {
			t.Fatalf("mkdir %s failed: %v", name, err)
		}
	}
	all := completeLocalDirs(root+string(os.PathSeparator), false)
	if len(all) != 3 {
		t.Fatalf("expected 3 completions on trailing separator, got %d", len(all))
	}
	filtered := completeLocalDirs(filepath.Join(root, "find"), false)
	if len(filtered) != 1 || filtered[0].Name != "findAverageGo" {
		t.Fatalf("unexpected prefix completions: %+v", filtered)
	}
}

func TestBrowseLocalDirs_CanonicalRootAndCaseMatch(t *testing.T) {
	root := t.TempDir()
	res, err := browseLocalDirs(strings.ToLower(root), false)
	if err != nil {
		t.Fatalf("browseLocalDirs failed: %v", err)
	}
	if len(res.Ancestors) == 0 || len(res.Roots) == 0 {
		t.Fatalf("expected non-empty ancestors and roots")
	}
	top := res.Ancestors[0].Path
	matched := false
	for _, r := range res.Roots {
		if r.Path == top {
			matched = true
			break
		}
	}
	if !matched {
		t.Fatalf("expected root %q in res.Roots %+v", top, res.Roots)
	}
}

func TestBrowseMakeDir_CreatesAndValidates(t *testing.T) {
	root := t.TempDir()
	created, err := browseMakeDir(root, "Movies")
	if err != nil || !isExistingDir(created) {
		t.Fatalf("browseMakeDir failed: %v", err)
	}
	for _, bad := range []string{"", ".", "..", "a/b", `a\b`} {
		if _, err := browseMakeDir(root, bad); err == nil {
			t.Fatalf("expected validation error for %q", bad)
		}
	}
}
