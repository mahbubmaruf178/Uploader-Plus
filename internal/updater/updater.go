package updater

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/version"
	"uploaderplus/pkg/logger"
)

const (
	defaultAPIBase  = "https://api.github.com"
	maxDownloadSize = 512 * 1024 * 1024 // 512 MiB safety cap
)

// ReleaseInfo describes the latest available release and whether an upgrade is needed.
type ReleaseInfo struct {
	CurrentVersion  string `json:"current_version"`
	LatestVersion   string `json:"latest_version"`
	UpdateAvailable bool   `json:"update_available"`
	ReleaseURL      string `json:"release_url"`
	ReleaseNotes    string `json:"release_notes"`
	PublishedAt     string `json:"published_at"`
	AssetName       string `json:"asset_name"`
	AssetURL        string `json:"asset_url"`
	AssetSize       int64  `json:"asset_size"`
	ChecksumURL     string `json:"checksum_url,omitempty"`
	Repo            string `json:"repo"`
}

// ProgressCallback receives download progress updates while fetching an update binary.
type ProgressCallback func(downloaded, total int64, percent float64)

type githubRelease struct {
	TagName     string        `json:"tag_name"`
	Name        string        `json:"name"`
	Body        string        `json:"body"`
	HTMLURL     string        `json:"html_url"`
	PublishedAt string        `json:"published_at"`
	Draft       bool          `json:"draft"`
	Prerelease  bool          `json:"prerelease"`
	Assets      []githubAsset `json:"assets"`
}

type githubAsset struct {
	Name               string `json:"name"`
	Size               int64  `json:"size"`
	BrowserDownloadURL string `json:"browser_download_url"`
}

var (
	applyMu sync.Mutex
	// apiBaseURL can be overridden in unit tests.
	apiBaseURL = defaultAPIBase
)

// Repo returns the configured GitHub repository ("owner/repo") for updates.
func Repo() string {
	if env := strings.TrimSpace(os.Getenv("UP_UPDATE_REPO")); env != "" {
		return env
	}
	return version.DefaultUpdateRepo
}

// CleanupOldBinary removes any leftover ".old" backup executable left behind after a Windows self-update.
func CleanupOldBinary() {
	exePath, err := os.Executable()
	if err != nil {
		return
	}
	if resolved, err := filepath.EvalSymlinks(exePath); err == nil {
		exePath = resolved
	}
	oldPath := exePath + ".old"
	if _, err := os.Stat(oldPath); err == nil {
		if rmErr := os.Remove(oldPath); rmErr == nil {
			logger.Infof("[Updater] Cleaned up previous executable backup: %s", oldPath)
		}
	}
}

// Check queries GitHub Releases for the latest stable version and picks the matching platform asset.
func Check(ctx context.Context, repo string, isHeadless bool) (*ReleaseInfo, error) {
	if strings.TrimSpace(repo) == "" {
		repo = Repo()
	}
	if ctx == nil {
		ctx = context.Background()
	}

	url := fmt.Sprintf("%s/repos/%s/releases/latest", strings.TrimRight(apiBaseURL, "/"), repo)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "UploaderPlus/"+version.Current)
	if tok := strings.TrimSpace(os.Getenv("GITHUB_TOKEN")); tok != "" {
		req.Header.Set("Authorization", "Bearer "+tok)
	}

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed to contact GitHub releases API: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return &ReleaseInfo{
			CurrentVersion:  version.Current,
			LatestVersion:   version.Current,
			UpdateAvailable: false,
			Repo:            repo,
		}, nil
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("GitHub API returned HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var rel githubRelease
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2*1024*1024)).Decode(&rel); err != nil {
		return nil, fmt.Errorf("failed to decode GitHub release JSON: %w", err)
	}

	latest := strings.TrimSpace(rel.TagName)
	if latest == "" {
		latest = strings.TrimSpace(rel.Name)
	}

	info := &ReleaseInfo{
		CurrentVersion:  version.Current,
		LatestVersion:   strings.TrimPrefix(latest, "v"),
		UpdateAvailable: CompareSemver(latest, version.Current) > 0,
		ReleaseURL:      rel.HTMLURL,
		ReleaseNotes:    strings.TrimSpace(rel.Body),
		PublishedAt:     rel.PublishedAt,
		Repo:            repo,
	}

	if asset := matchPlatformAsset(rel.Assets, runtime.GOOS, runtime.GOARCH, isHeadless); asset != nil {
		info.AssetName = asset.Name
		info.AssetURL = asset.BrowserDownloadURL
		info.AssetSize = asset.Size
	}
	if cs := matchChecksumAsset(rel.Assets, info.AssetName); cs != nil {
		info.ChecksumURL = cs.BrowserDownloadURL
	}

	return info, nil
}

// Apply downloads the release binary, verifies its SHA-256 checksum if provided,
// and atomically replaces the current executable on disk.
func Apply(ctx context.Context, info *ReleaseInfo, onProgress ProgressCallback) (string, error) {
	if info == nil || info.AssetURL == "" {
		return "", errors.New("no downloadable binary asset available for this platform (" + runtime.GOOS + "/" + runtime.GOARCH + ")")
	}
	if !applyMu.TryLock() {
		return "", errors.New("an update is already in progress")
	}
	defer applyMu.Unlock()
	if ctx == nil {
		ctx = context.Background()
	}
	exePath, expectedHash, err := prepareUpdateApply(ctx, info)
	if err != nil {
		return "", err
	}
	tmpPath, downloaded, err := downloadUpdateToTemp(ctx, info, filepath.Dir(exePath), expectedHash, onProgress)
	if err != nil {
		return "", err
	}
	if err := installVerifiedUpdate(exePath, tmpPath, info.LatestVersion); err != nil {
		return "", err
	}
	if onProgress != nil {
		onProgress(downloaded, downloaded, 100.0)
	}
	return exePath, nil
}

func prepareUpdateApply(ctx context.Context, info *ReleaseInfo) (string, string, error) {
	exePath, err := resolveCurrentExecutable()
	if err != nil {
		return "", "", err
	}
	expectedHash, err := resolveExpectedUpdateHash(ctx, info)
	if err != nil {
		return "", "", err
	}
	return exePath, expectedHash, nil
}

func resolveCurrentExecutable() (string, error) {
	exePath, err := os.Executable()
	if err != nil {
		return "", fmt.Errorf("failed to resolve current executable: %w", err)
	}
	if resolved, err := filepath.EvalSymlinks(exePath); err == nil {
		exePath = resolved
	}
	return exePath, nil
}

func resolveExpectedUpdateHash(ctx context.Context, info *ReleaseInfo) (string, error) {
	if info.ChecksumURL == "" {
		return "", nil
	}
	h, err := fetchExpectedSHA256(ctx, info.ChecksumURL, info.AssetName)
	if err != nil {
		logger.Warnf("[Updater] Could not fetch checksum (%v); aborting for safety", err)
		return "", fmt.Errorf("checksum verification failed: %w", err)
	}
	return h, nil
}

func downloadUpdateToTemp(ctx context.Context, info *ReleaseInfo, exeDir, expectedHash string, onProgress ProgressCallback) (string, int64, error) {
	tmpFile, err := os.CreateTemp(exeDir, ".uploaderplus-update-*.tmp")
	if err != nil {
		return "", 0, fmt.Errorf("failed to create temp file in %s (check write permissions): %w", exeDir, err)
	}
	tmpPath := tmpFile.Name()
	cleanupTmp := true
	defer func() {
		_ = tmpFile.Close()
		if cleanupTmp {
			_ = os.Remove(tmpPath)
		}
	}()

	resp, err := openUpdateDownloadResp(ctx, info.AssetURL)
	if err != nil {
		return "", 0, err
	}
	defer resp.Body.Close()

	downloaded, actualHash, err := streamUpdateToFile(resp, tmpFile, info, onProgress)
	if err != nil {
		return "", 0, err
	}
	if err := finalizeVerifiedTempFile(tmpFile, actualHash, expectedHash, info.AssetName, downloaded); err != nil {
		return "", 0, err
	}
	cleanupTmp = false
	return tmpPath, downloaded, nil
}

func openUpdateDownloadResp(ctx context.Context, assetURL string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, assetURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "UploaderPlus/"+version.Current)
	if tok := strings.TrimSpace(os.Getenv("GITHUB_TOKEN")); tok != "" {
		req.Header.Set("Authorization", "Bearer "+tok)
	}
	resp, err := (&http.Client{Timeout: 0}).Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed downloading update binary: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		resp.Body.Close()
		return nil, fmt.Errorf("update download returned HTTP %d", resp.StatusCode)
	}
	return resp, nil
}

func streamUpdateToFile(resp *http.Response, tmpFile *os.File, info *ReleaseInfo, onProgress ProgressCallback) (int64, string, error) {
	total := resp.ContentLength
	if total <= 0 {
		total = info.AssetSize
	}
	hasher := sha256.New()
	limited := io.LimitReader(resp.Body, maxDownloadSize)
	buf := make([]byte, 64*1024)
	var downloaded int64
	var lastEmit time.Time
	for {
		n, readErr := limited.Read(buf)
		if n > 0 {
			if _, wErr := tmpFile.Write(buf[:n]); wErr != nil {
				return 0, "", fmt.Errorf("failed writing update binary: %w", wErr)
			}
			_, _ = hasher.Write(buf[:n])
			downloaded += int64(n)
			emitUpdateProgress(onProgress, downloaded, total, &lastEmit)
		}
		if readErr == io.EOF {
			return downloaded, hex.EncodeToString(hasher.Sum(nil)), nil
		}
		if readErr != nil {
			return 0, "", fmt.Errorf("interrupted while downloading update: %w", readErr)
		}
	}
}

func emitUpdateProgress(onProgress ProgressCallback, downloaded, total int64, lastEmit *time.Time) {
	if onProgress == nil || (time.Since(*lastEmit) < 150*time.Millisecond && (total <= 0 || downloaded < total)) {
		return
	}
	*lastEmit = time.Now()
	pct := 0.0
	if total > 0 {
		pct = min(float64(downloaded)/float64(total)*100.0, 100.0)
	}
	onProgress(downloaded, total, pct)
}

func finalizeVerifiedTempFile(tmpFile *os.File, actualHash, expectedHash, assetName string, downloaded int64) error {
	if downloaded == 0 {
		return errors.New("downloaded update binary is empty")
	}
	if err := tmpFile.Sync(); err != nil {
		return fmt.Errorf("failed syncing update file: %w", err)
	}
	if err := tmpFile.Close(); err != nil {
		return fmt.Errorf("failed closing update file: %w", err)
	}
	if expectedHash != "" {
		if !strings.EqualFold(actualHash, expectedHash) {
			return fmt.Errorf("SHA-256 mismatch: expected %s, got %s", expectedHash, actualHash)
		}
		logger.Infof("[Updater] SHA-256 verified for %s (%s)", assetName, actualHash[:12])
	}
	return nil
}

func installVerifiedUpdate(exePath, tmpPath, latestVersion string) error {
	if runtime.GOOS != "windows" {
		if err := os.Chmod(tmpPath, 0o755); err != nil {
			_ = os.Remove(tmpPath)
			return fmt.Errorf("failed to chmod updated binary: %w", err)
		}
	}
	if err := replaceBinary(exePath, tmpPath); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	logger.Infof("[Updater] Successfully updated %s to v%s", exePath, latestVersion)
	return nil
}

func replaceBinary(exePath, tmpPath string) error {
	if runtime.GOOS != "windows" {
		if err := os.Rename(tmpPath, exePath); err != nil {
			return fmt.Errorf("failed to replace binary %s: %w", exePath, err)
		}
		return nil
	}

	oldPath := exePath + ".old"
	_ = os.Remove(oldPath)

	if err := os.Rename(exePath, oldPath); err != nil {
		return fmt.Errorf("failed to move running executable aside: %w", err)
	}
	if err := os.Rename(tmpPath, exePath); err != nil {
		// Roll back so the user is never left without an executable
		_ = os.Rename(oldPath, exePath)
		return fmt.Errorf("failed to install new executable: %w", err)
	}
	return nil
}

// RestartSelf spawns the newly installed or current binary with UP_RESTART_WAIT_PID set
// so the child waits for this process to finish releasing ports/locks before starting.
func RestartSelf(args []string) error {
	exePath, err := os.Executable()
	if err != nil {
		return err
	}
	if resolved, err := filepath.EvalSymlinks(exePath); err == nil {
		exePath = resolved
	}
	cmd := exec.Command(exePath, args...)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin
	cmd.Env = buildRestartEnv(os.Environ(), os.Getpid())
	configureDetachedRelaunch(cmd)
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed to relaunch %s: %w", exePath, err)
	}
	return nil
}

// CompareSemver returns >0 if a > b, <0 if a < b, and 0 if equal.
func CompareSemver(a, b string) int {
	pa, preA := parseSemver(a)
	pb, preB := parseSemver(b)
	for i := 0; i < 3; i++ {
		if pa[i] != pb[i] {
			if pa[i] > pb[i] {
				return 1
			}
			return -1
		}
	}
	// Stable release > prerelease of same version
	if preA == "" && preB != "" {
		return 1
	}
	if preA != "" && preB == "" {
		return -1
	}
	return strings.Compare(preA, preB)
}

func parseSemver(s string) ([3]int, string) {
	var nums [3]int
	clean := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(s, "v"), "V"))
	pre := ""
	if idx := strings.IndexByte(clean, '+'); idx >= 0 {
		clean = clean[:idx]
	}
	if idx := strings.IndexByte(clean, '-'); idx >= 0 {
		pre = clean[idx+1:]
		clean = clean[:idx]
	}
	parts := strings.Split(clean, ".")
	for i := 0; i < 3 && i < len(parts); i++ {
		n, _ := strconv.Atoi(parts[i])
		nums[i] = n
	}
	return nums, pre
}

func friendlyArchAliases(goarch string) []string {
	switch strings.ToLower(goarch) {
	case "amd64":
		return []string{"x64", "amd64"}
	case "386":
		return []string{"x86", "386"}
	default:
		return []string{strings.ToLower(goarch)}
	}
}

func preferredAssetNames(goos, goarch, ext string, isHeadless bool) []string {
	var preferred []string
	for _, arch := range friendlyArchAliases(goarch) {
		if isHeadless {
			preferred = append(preferred,
				fmt.Sprintf("uploaderplus-%s-%s-headless%s", goos, arch, ext),
				fmt.Sprintf("uploaderplus_%s_%s_headless%s", goos, arch, ext),
			)
		}
		preferred = append(preferred,
			fmt.Sprintf("uploaderplus-%s-%s%s", goos, arch, ext),
			fmt.Sprintf("uploaderplus_%s_%s%s", goos, arch, ext),
		)
	}
	return preferred
}

func fuzzyMatchPlatformAsset(assets []githubAsset, goos string, archAliases []string, isHeadless bool) *githubAsset {
	for i := range assets {
		lower := strings.ToLower(assets[i].Name)
		if strings.HasSuffix(lower, ".sha256") || strings.HasSuffix(lower, ".txt") ||
			strings.HasSuffix(lower, ".zip") || strings.HasSuffix(lower, ".tar.gz") {
			continue
		}
		if !strings.Contains(lower, goos) {
			continue
		}
		if goos == "windows" && !strings.HasSuffix(lower, ".exe") {
			continue
		}
		if !isHeadless && strings.Contains(lower, "headless") {
			continue
		}
		for _, arch := range archAliases {
			if strings.Contains(lower, arch) {
				return &assets[i]
			}
		}
	}
	return nil
}

func matchPlatformAsset(assets []githubAsset, goos, goarch string, isHeadless bool) *githubAsset {
	ext := ""
	if goos == "windows" {
		ext = ".exe"
	}
	for _, want := range preferredAssetNames(goos, goarch, ext, isHeadless) {
		for i := range assets {
			if strings.EqualFold(assets[i].Name, want) {
				return &assets[i]
			}
		}
	}
	return fuzzyMatchPlatformAsset(assets, goos, friendlyArchAliases(goarch), isHeadless)
}

func matchChecksumAsset(assets []githubAsset, assetName string) *githubAsset {
	if assetName != "" {
		wantExact := strings.ToLower(assetName + ".sha256")
		for i := range assets {
			if strings.ToLower(assets[i].Name) == wantExact {
				return &assets[i]
			}
		}
	}
	for i := range assets {
		lower := strings.ToLower(assets[i].Name)
		if lower == "checksums.txt" || lower == "sha256sums.txt" || lower == "sha256sums" {
			return &assets[i]
		}
	}
	return nil
}

func fetchExpectedSHA256(ctx context.Context, checksumURL, assetName string) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, checksumURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", "UploaderPlus/"+version.Current)
	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("checksum HTTP %d", resp.StatusCode)
	}

	scanner := bufio.NewScanner(io.LimitReader(resp.Body, 256*1024))
	wantLower := strings.ToLower(assetName)
	var singleHash string
	lineCount := 0

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		lineCount++
		fields := strings.Fields(line)
		if len(fields) == 1 && len(fields[0]) == 64 {
			singleHash = fields[0]
			continue
		}
		if len(fields) >= 2 && len(fields[0]) == 64 {
			fname := strings.ToLower(strings.TrimPrefix(fields[1], "*"))
			if fname == wantLower || filepath.Base(fname) == wantLower {
				return fields[0], nil
			}
		}
	}
	if lineCount == 1 && singleHash != "" {
		return singleHash, nil
	}
	return "", fmt.Errorf("no SHA-256 entry found for %s", assetName)
}
