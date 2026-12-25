package updater

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"runtime"
	"testing"

	"uploaderplus/internal/version"
)

func TestCompareSemver(t *testing.T) {
	cases := []struct {
		a, b string
		want int
	}{
		{"v2.1.0", "2.0.0", 1},
		{"2.0.1", "2.0.0", 1},
		{"2.0.0", "v2.0.0", 0},
		{"1.9.9", "2.0.0", -1},
		{"2.0.0", "2.0.0-beta.1", 1},
		{"2.0.0-beta.1", "2.0.0", -1},
		{"v3.0.0", "v2.99.99", 1},
	}

	for _, tc := range cases {
		got := CompareSemver(tc.a, tc.b)
		if (got > 0 && tc.want <= 0) || (got < 0 && tc.want >= 0) || (got == 0 && tc.want != 0) {
			t.Errorf("CompareSemver(%q, %q) = %d, want sign %d", tc.a, tc.b, got, tc.want)
		}
	}
}

func TestCheckFindsMatchingPlatformAssetAndChecksum(t *testing.T) {
	ext := ""
	if runtime.GOOS == "windows" {
		ext = ".exe"
	}
	wantAsset := "uploaderplus-" + runtime.GOOS + "-" + runtime.GOARCH + ext
	payload := []byte("fake-binary-bytes")
	sum := sha256.Sum256(payload)
	sumHex := hex.EncodeToString(sum[:])

	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/repos/test/repo/releases/latest":
			_ = json.NewEncoder(w).Encode(githubRelease{
				TagName: "v9.9.9",
				Body:    "New features!",
				HTMLURL: "https://github.com/test/repo/releases/tag/v9.9.9",
				Assets: []githubAsset{
					{Name: wantAsset, Size: int64(len(payload)), BrowserDownloadURL: srv.URL + "/dl/" + wantAsset},
					{Name: "checksums.txt", Size: 80, BrowserDownloadURL: srv.URL + "/dl/checksums.txt"},
				},
			})
		case "/dl/checksums.txt":
			_, _ = w.Write([]byte(sumHex + "  " + wantAsset + "\n"))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	prevBase := apiBaseURL
	apiBaseURL = srv.URL
	defer func() { apiBaseURL = prevBase }()

	prevVer := version.Current
	version.Current = "2.0.0"
	defer func() { version.Current = prevVer }()

	info, err := Check(context.Background(), "test/repo", false)
	if err != nil {
		t.Fatalf("Check failed: %v", err)
	}
	if !info.UpdateAvailable {
		t.Fatal("expected UpdateAvailable=true")
	}
	if info.LatestVersion != "9.9.9" {
		t.Fatalf("expected LatestVersion=9.9.9, got %q", info.LatestVersion)
	}
	if info.AssetName != wantAsset {
		t.Fatalf("expected AssetName=%q, got %q", wantAsset, info.AssetName)
	}
	if info.ChecksumURL == "" {
		t.Fatal("expected ChecksumURL to be resolved")
	}

	gotHash, err := fetchExpectedSHA256(context.Background(), info.ChecksumURL, info.AssetName)
	if err != nil {
		t.Fatalf("fetchExpectedSHA256 failed: %v", err)
	}
	if gotHash != sumHex {
		t.Fatalf("expected hash %s, got %s", sumHex, gotHash)
	}
}

func TestMatchPlatformAsset_FriendlyArchNames(t *testing.T) {
	assets := []githubAsset{
		{Name: "UploaderPlus-Windows-x64.exe"},
		{Name: "UploaderPlus-Windows-x86.exe"},
		{Name: "UploaderPlus-Windows-arm64.exe"},
		{Name: "UploaderPlus-Linux-x64"},
		{Name: "UploaderPlus-Linux-x64-headless"},
		{Name: "UploaderPlus-Linux-x86-headless"},
		{Name: "UploaderPlus-Linux-arm64-headless"},
	}
	cases := []struct {
		goos, goarch string
		headless     bool
		want         string
	}{
		{"windows", "amd64", false, "UploaderPlus-Windows-x64.exe"},
		{"windows", "386", false, "UploaderPlus-Windows-x86.exe"},
		{"windows", "arm64", false, "UploaderPlus-Windows-arm64.exe"},
		{"linux", "amd64", false, "UploaderPlus-Linux-x64"},
		{"linux", "amd64", true, "UploaderPlus-Linux-x64-headless"},
		{"linux", "386", true, "UploaderPlus-Linux-x86-headless"},
		{"linux", "arm64", true, "UploaderPlus-Linux-arm64-headless"},
	}
	for _, tc := range cases {
		got := matchPlatformAsset(assets, tc.goos, tc.goarch, tc.headless)
		if got == nil || got.Name != tc.want {
			t.Fatalf("match(%s,%s,%v) = %+v, want %q", tc.goos, tc.goarch, tc.headless, got, tc.want)
		}
	}
}
