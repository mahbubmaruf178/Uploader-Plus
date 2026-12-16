package cloudflarer2

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/crypto"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/pacer"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

// Constants modeled after https://rclone.org/s3/#cloudflare-r2.
const (
	R2DefaultRegion       = "auto"
	r2DefaultRegion       = R2DefaultRegion
	r2SinglePartMaxSize   = 20 * 1024 * 1024 // 20 MiB threshold before switching to S3 Multipart Upload
	r2MultipartChunkSize  = 16 * 1024 * 1024 // 16 MiB multipart chunk size
	r2UnsignedPayloadHash = "UNSIGNED-PAYLOAD"
)

// CloudflareR2Manager implements domain.HostFileManager for Cloudflare R2 and S3-compatible APIs.
type CloudflareR2Manager struct {
	AccessKeyID        string
	SecretAccessKey    string
	Endpoint           string
	Region             string
	LocationConstraint string
	ProviderID         string
	DefaultBucket      string
	DefaultPrefix      string
	PublicBaseURL      string
	Client             *http.Client
}

// NewCloudflareR2Manager constructs a CloudflareR2Manager from an UploadConfig.
// Mapping:
// - AccessKeyID:     cfg.Username (or cfg.ClientID)
// - SecretAccessKey: cfg.Pass (or cfg.ClientSecret; supports plain or rclone-obscured)
// - Endpoint:        cfg.APIKey or cfg.DeviceID (accepts full https://<account_id>.r2.cloudflarestorage.com or bare <account_id>)
// - Bucket/Prefix:   cfg.RootFolderID (e.g. "my-bucket" or "my-bucket/videos")
// - PublicBaseURL:   cfg.ShareID (optional custom domain or https://pub-xxx.r2.dev URL for public links)
// - Region:          cfg.TwoFA (defaults to "auto" per https://rclone.org/s3/#cloudflare-r2)
func NewCloudflareR2Manager(cfg *config.UploadConfig) *CloudflareR2Manager {
	if cfg == nil {
		return &CloudflareR2Manager{
			Region: r2DefaultRegion,
			Client: &http.Client{Timeout: 0},
		}
	}

	rawEndpoint := strings.TrimSpace(cfg.Host)
	accessKey := strings.TrimSpace(cfg.Username)
	if accessKey == "" {
		accessKey = strings.TrimSpace(cfg.ClientID)
	}
	if accessKey == "" && rawEndpoint != "" {
		// Host Manager forms store Endpoint in cfg.Host and Access Key ID in cfg.APIKey
		accessKey = strings.TrimSpace(cfg.APIKey)
	}
	secretKey := strings.TrimSpace(cfg.Pass)
	if secretKey == "" {
		secretKey = strings.TrimSpace(cfg.ClientSecret)
	}
	if rawEndpoint == "" {
		// Legacy fallback where cfg.APIKey or cfg.DeviceID held the R2 endpoint/account ID
		if accessKey != "" {
			rawEndpoint = strings.TrimSpace(cfg.APIKey)
		}
		if rawEndpoint == "" {
			rawEndpoint = strings.TrimSpace(cfg.DeviceID)
		}
		if accessKey == "" {
			accessKey = strings.TrimSpace(cfg.APIKey)
		}
	}
	region := strings.TrimSpace(cfg.TwoFA)
	locationConstraint := strings.TrimSpace(cfg.SharePwd)
	if locationConstraint == "" {
		locationConstraint = region
	}
	rootBucketPath := strings.TrimSpace(cfg.RootFolderID)
	publicURL := strings.TrimSpace(cfg.ShareID)

	// Allow pasting an rclone.conf [r2] INI section into APIKey or RefreshToken
	for _, block := range []string{cfg.APIKey, cfg.RefreshToken} {
		if strings.Contains(block, "access_key_id") && strings.Contains(block, "secret_access_key") {
			for _, line := range strings.Split(block, "\n") {
				line = strings.TrimSpace(line)
				if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, ";") || strings.HasPrefix(line, "[") {
					continue
				}
				parts := strings.SplitN(line, "=", 2)
				if len(parts) != 2 {
					continue
				}
				k := strings.ToLower(strings.TrimSpace(parts[0]))
				v := strings.TrimSpace(parts[1])
				switch k {
				case "access_key_id":
					if accessKey == "" {
						accessKey = v
					}
				case "secret_access_key":
					if secretKey == "" {
						secretKey = v
					}
				case "endpoint":
					if rawEndpoint == "" || rawEndpoint == block {
						rawEndpoint = v
					}
				case "region":
					if region == "" {
						region = v
					}
				}
			}
		}
	}

	if secretKey != "" {
		secretKey = revealRcloneSecret(secretKey)
	}
	if region == "" {
		region = r2DefaultRegion
	}

	endpoint, embeddedBucket := normalizeR2Endpoint(rawEndpoint)
	defaultBucket, defaultPrefix := splitR2BucketAndPrefix(rootBucketPath)
	if defaultBucket == "" && embeddedBucket != "" {
		defaultBucket = embeddedBucket
	}

	return &CloudflareR2Manager{
		AccessKeyID:        accessKey,
		SecretAccessKey:    secretKey,
		Endpoint:           endpoint,
		Region:             region,
		LocationConstraint: locationConstraint,
		DefaultBucket:      defaultBucket,
		DefaultPrefix:      defaultPrefix,
		PublicBaseURL:      strings.TrimRight(publicURL, "/"),
		Client:             &http.Client{Timeout: 0},
	}
}

// normalizeR2Endpoint turns either a bare Cloudflare Account ID (e.g. "a1b2c3d4...") or an endpoint URL
// into a clean base URL ("https://<account_id>.r2.cloudflarestorage.com") and optional bucket path.
func normalizeR2Endpoint(raw string) (string, string) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", ""
	}
	if !strings.Contains(s, ".") && !strings.Contains(s, "/") && !strings.Contains(s, ":") {
		// Bare Cloudflare Account ID
		return fmt.Sprintf("https://%s.r2.cloudflarestorage.com", s), ""
	}
	if !strings.HasPrefix(s, "http://") && !strings.HasPrefix(s, "https://") {
		s = "https://" + s
	}
	u, err := url.Parse(s)
	if err != nil || u.Host == "" {
		return strings.TrimRight(s, "/"), ""
	}
	embeddedBucket := strings.Trim(u.Path, "/")
	base := fmt.Sprintf("%s://%s", u.Scheme, u.Host)
	return base, embeddedBucket
}

func splitR2BucketAndPrefix(raw string) (string, string) {
	cleaned := strings.Trim(strings.TrimSpace(raw), "/")
	if cleaned == "" || strings.EqualFold(cleaned, "root") {
		return "", ""
	}
	parts := strings.SplitN(cleaned, "/", 2)
	bucket := strings.TrimSpace(parts[0])
	prefix := ""
	if len(parts) > 1 {
		prefix = strings.Trim(strings.TrimSpace(parts[1]), "/")
	}
	return bucket, prefix
}

func (r *CloudflareR2Manager) validateConfig() error {
	if r.AccessKeyID == "" || r.SecretAccessKey == "" {
		return fmt.Errorf("cloudflare_r2 credentials missing: provide Access Key ID and Secret Access Key in Host Manager")
	}
	if r.Endpoint == "" {
		return fmt.Errorf("cloudflare_r2 endpoint missing: provide your Account ID or https://<ACCOUNT_ID>.r2.cloudflarestorage.com endpoint in Host Manager")
	}
	return nil
}

// resolveLocation resolves a UI folderID into (bucket, prefix).
// If DefaultBucket is configured, folderID is relative to DefaultBucket (unless it already starts with DefaultBucket+"/" or is empty).
func (r *CloudflareR2Manager) resolveLocation(folderID string) (string, string) {
	trimmed := strings.Trim(strings.TrimSpace(folderID), "/")
	if trimmed == "" || strings.EqualFold(trimmed, "root") {
		return r.DefaultBucket, r.DefaultPrefix
	}

	if r.DefaultBucket != "" {
		if trimmed == r.DefaultBucket {
			return r.DefaultBucket, ""
		}
		if strings.HasPrefix(trimmed, r.DefaultBucket+"/") {
			sub := strings.Trim(strings.TrimPrefix(trimmed, r.DefaultBucket+"/"), "/")
			return r.DefaultBucket, sub
		}
		if r.DefaultPrefix != "" && !strings.HasPrefix(trimmed, r.DefaultPrefix) {
			return r.DefaultBucket, strings.Trim(r.DefaultPrefix+"/"+trimmed, "/")
		}
		return r.DefaultBucket, trimmed
	}

	return splitR2BucketAndPrefix(trimmed)
}

// s3PercentEncode encodes a string according to AWS SigV4 / RFC 3986 URI encoding rules:
// only unreserved bytes A-Z a-z 0-9 - _ . ~ remain unescaped; every other byte is %XX uppercase.
func s3PercentEncode(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	const upperHex = "0123456789ABCDEF"
	for i := 0; i < len(s); i++ {
		c := s[i]
		if (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ||
			c == '-' || c == '_' || c == '.' || c == '~' {
			b.WriteByte(c)
		} else {
			b.WriteByte('%')
			b.WriteByte(upperHex[c>>4])
			b.WriteByte(upperHex[c&0x0F])
		}
	}
	return b.String()
}

func escapeS3KeyPath(key string) string {
	trimmed := strings.TrimLeft(key, "/")
	if trimmed == "" {
		return ""
	}
	segs := strings.Split(trimmed, "/")
	for i, seg := range segs {
		segs[i] = s3PercentEncode(seg)
	}
	return strings.Join(segs, "/")
}

// signR2Request signs an HTTP request using AWS Signature Version 4 for Cloudflare R2 (region="auto", service="s3").
func (r *CloudflareR2Manager) signR2Request(req *http.Request, payloadHash string) {
	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")

	if payloadHash == "" {
		payloadHash = r2UnsignedPayloadHash
	}

	req.Header.Set("Host", req.URL.Host)
	req.Header.Set("X-Amz-Date", amzDate)
	req.Header.Set("X-Amz-Content-Sha256", payloadHash)

	headersToSign := map[string]string{
		"host":                 req.URL.Host,
		"x-amz-content-sha256": payloadHash,
		"x-amz-date":           amzDate,
	}
	if ct := req.Header.Get("Content-Type"); ct != "" {
		headersToSign["content-type"] = strings.TrimSpace(ct)
	}
	if cs := req.Header.Get("x-amz-copy-source"); cs != "" {
		headersToSign["x-amz-copy-source"] = strings.TrimSpace(cs)
	}

	var signedHeaderNames []string
	for k := range headersToSign {
		signedHeaderNames = append(signedHeaderNames, k)
	}
	sort.Strings(signedHeaderNames)

	var canonicalHeaders strings.Builder
	for _, k := range signedHeaderNames {
		canonicalHeaders.WriteString(k)
		canonicalHeaders.WriteByte(':')
		canonicalHeaders.WriteString(headersToSign[k])
		canonicalHeaders.WriteByte('\n')
	}
	signedHeadersStr := strings.Join(signedHeaderNames, ";")

	canonicalURI := req.URL.EscapedPath()
	if canonicalURI == "" {
		canonicalURI = "/"
	}

	queryVals := req.URL.Query()
	var queryKeys []string
	for k := range queryVals {
		queryKeys = append(queryKeys, k)
	}
	sort.Strings(queryKeys)
	var canonicalQueryParts []string
	for _, k := range queryKeys {
		vals := queryVals[k]
		sort.Strings(vals)
		for _, v := range vals {
			canonicalQueryParts = append(canonicalQueryParts, s3PercentEncode(k)+"="+s3PercentEncode(v))
		}
	}
	canonicalQuery := strings.Join(canonicalQueryParts, "&")

	canonicalRequest := strings.Join([]string{
		req.Method,
		canonicalURI,
		canonicalQuery,
		canonicalHeaders.String(),
		signedHeadersStr,
		payloadHash,
	}, "\n")

	region := r.Region
	if region == "" {
		region = r2DefaultRegion
	}
	credentialScope := fmt.Sprintf("%s/%s/s3/aws4_request", dateStamp, region)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+r.SecretAccessKey), dateStamp)
	kRegion := hmacSHA256(kDate, region)
	kService := hmacSHA256(kRegion, "s3")
	kSigning := hmacSHA256(kService, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	authHeader := fmt.Sprintf(
		"AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		r.AccessKeyID,
		credentialScope,
		signedHeadersStr,
		signature,
	)
	req.Header.Set("Authorization", authHeader)
}

// presignR2GetURL builds a presigned S3 GET URL valid for expires duration (up to 7 days).
func (r *CloudflareR2Manager) presignR2GetURL(bucket, key string, expires time.Duration) string {
	if r.PublicBaseURL != "" {
		return fmt.Sprintf("%s/%s", r.PublicBaseURL, escapeS3KeyPath(key))
	}
	u, err := url.Parse(r.Endpoint)
	if err != nil || u.Host == "" {
		return fmt.Sprintf("%s/%s/%s", strings.TrimRight(r.Endpoint, "/"), bucket, escapeS3KeyPath(key))
	}

	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	region := r.Region
	if region == "" {
		region = r2DefaultRegion
	}
	expSec := int(expires.Seconds())
	if expSec <= 0 || expSec > 604800 {
		expSec = 604800 // 7 days
	}

	credentialScope := fmt.Sprintf("%s/%s/s3/aws4_request", dateStamp, region)
	canonicalURI := "/" + url.PathEscape(bucket) + "/" + escapeS3KeyPath(key)

	q := url.Values{}
	q.Set("X-Amz-Algorithm", "AWS4-HMAC-SHA256")
	q.Set("X-Amz-Credential", r.AccessKeyID+"/"+credentialScope)
	q.Set("X-Amz-Date", amzDate)
	q.Set("X-Amz-Expires", fmt.Sprintf("%d", expSec))
	q.Set("X-Amz-SignedHeaders", "host")

	var queryKeys []string
	for k := range q {
		queryKeys = append(queryKeys, k)
	}
	sort.Strings(queryKeys)
	var canonicalQueryParts []string
	for _, k := range queryKeys {
		canonicalQueryParts = append(canonicalQueryParts, s3PercentEncode(k)+"="+s3PercentEncode(q.Get(k)))
	}
	canonicalQuery := strings.Join(canonicalQueryParts, "&")

	canonicalRequest := strings.Join([]string{
		http.MethodGet,
		canonicalURI,
		canonicalQuery,
		"host:" + u.Host + "\n",
		"host",
		r2UnsignedPayloadHash,
	}, "\n")

	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+r.SecretAccessKey), dateStamp)
	kRegion := hmacSHA256(kDate, region)
	kService := hmacSHA256(kRegion, "s3")
	kSigning := hmacSHA256(kService, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	return fmt.Sprintf("%s://%s%s?%s&X-Amz-Signature=%s", u.Scheme, u.Host, canonicalURI, canonicalQuery, signature)
}

// GetCloudflareR2FilesWithCache lists buckets/folders/files in Cloudflare R2 with caching support.
func GetCloudflareR2FilesWithCache(cfg *config.UploadConfig, folderID string, noCache ...bool) (any, error) {
	return GetCloudflareR2FilesPage(cfg, folderID, "", noCache...)
}

// GetCloudflareR2FilesPage lists a single page of buckets/folders/files in Cloudflare R2.
func GetCloudflareR2FilesPage(cfg *config.UploadConfig, folderID, pageToken string, noCache ...bool) (any, error) {
	mgr := NewCloudflareR2Manager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListDirectoryPage(folderID, token)
	}
	return cache.CachedHostList("cloudflare_r2", cfg, folderID, noCache, func() (map[string]any, error) {
		return mgr.ListDirectoryPage(folderID, "")
	})
}

type r2ListAllMyBucketsResult struct {
	XMLName xml.Name `xml:"ListAllMyBucketsResult"`
	Buckets []struct {
		Name         string `xml:"Name"`
		CreationDate string `xml:"CreationDate"`
	} `xml:"Buckets>Bucket"`
}

type r2ListBucketResultV2 struct {
	XMLName               xml.Name `xml:"ListBucketResult"`
	Name                  string   `xml:"Name"`
	Prefix                string   `xml:"Prefix"`
	IsTruncated           bool     `xml:"IsTruncated"`
	NextContinuationToken string   `xml:"NextContinuationToken"`
	Contents              []struct {
		Key          string `xml:"Key"`
		LastModified string `xml:"LastModified"`
		ETag         string `xml:"ETag"`
		Size         int64  `xml:"Size"`
	} `xml:"Contents"`
	CommonPrefixes []struct {
		Prefix string `xml:"Prefix"`
	} `xml:"CommonPrefixes"`
}

func (r *CloudflareR2Manager) listBuckets(ctx context.Context) ([]string, error) {
	if err := r.validateConfig(); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.listBuckets: r.validateConfig failed: %v", err)
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, r.Endpoint+"/", nil)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.listBuckets: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	r.signR2Request(req, sha256Hex(nil))

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.listBuckets: httpClient.Do failed: %v", err)
		return nil, fmt.Errorf("cloudflare_r2 ListBuckets failed: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("cloudflare_r2 ListBuckets error (%d): %s", resp.StatusCode, string(body))
	}

	var parsed r2ListAllMyBucketsResult
	if err := xml.Unmarshal(body, &parsed); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.listBuckets: xml.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse ListBuckets XML: %w", err)
	}

	buckets := make([]string, 0, len(parsed.Buckets))
	for _, b := range parsed.Buckets {
		if b.Name != "" {
			buckets = append(buckets, b.Name)
		}
	}
	return buckets, nil
}

// ListDirectory lists folders and files inside a Cloudflare R2 bucket/prefix (or lists all buckets if at root with no DefaultBucket).
func (r *CloudflareR2Manager) ListDirectory(folderID string) (map[string]any, error) {
	return r.ListDirectoryPage(folderID, "")
}

func buildR2DirectoryResponse(folders, files []map[string]any, nextToken string, hasMore bool) map[string]any {
	return map[string]any{
		"status": 200,
		"pagination": config.PaginationMeta{
			NextToken: nextToken,
			HasMore:   hasMore,
			Total:     len(folders) + len(files),
		},
		"result": map[string]any{
			"folders": folders,
			"files":   files,
		},
	}
}

func (r *CloudflareR2Manager) listRootBucketsResponse(ctx context.Context) (map[string]any, error) {
	bucketNames, err := r.listBuckets(ctx)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.ListDirectoryPage: r.listBuckets failed: %v", err)
		return nil, err
	}
	folders := make([]map[string]any, 0, len(bucketNames))
	for _, bName := range bucketNames {
		folders = append(folders, map[string]any{
			"id":     bName,
			"fld_id": bName,
			"name":   bName,
			"code":   bName,
		})
	}
	return buildR2DirectoryResponse(folders, make([]map[string]any, 0), "", false), nil
}

func (r *CloudflareR2Manager) buildR2ListObjectsURL(bucket, normPrefix, pageToken string) string {
	q := url.Values{}
	q.Set("list-type", "2")
	q.Set("delimiter", "/")
	q.Set("max-keys", "1000")
	if normPrefix != "" {
		q.Set("prefix", normPrefix)
	}
	if cleanToken := strings.TrimSpace(pageToken); cleanToken != "" {
		q.Set("continuation-token", cleanToken)
	}
	return fmt.Sprintf("%s/%s?%s", r.Endpoint, url.PathEscape(bucket), q.Encode())
}

func (r *CloudflareR2Manager) fetchR2ListObjectsV2(ctx context.Context, bucket, normPrefix, pageToken string) (*r2ListBucketResultV2, error) {
	listURL := r.buildR2ListObjectsURL(bucket, normPrefix, pageToken)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, listURL, nil)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.ListDirectoryPage: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	r.signR2Request(req, sha256Hex(nil))
	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.ListDirectoryPage: httpClient.Do failed: %v", err)
		return nil, fmt.Errorf("cloudflare_r2 ListObjectsV2 failed: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("cloudflare_r2 ListObjectsV2 error (%d): %s", resp.StatusCode, string(body))
	}
	var parsed r2ListBucketResultV2
	if err := xml.Unmarshal(body, &parsed); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.ListDirectoryPage: xml.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse ListObjectsV2 XML: %w", err)
	}
	return &parsed, nil
}

func (r *CloudflareR2Manager) collectR2Folders(bucket string, parsed *r2ListBucketResultV2) []map[string]any {
	folders := make([]map[string]any, 0)
	seen := make(map[string]bool)
	for _, cp := range parsed.CommonPrefixes {
		subPrefix := strings.Trim(cp.Prefix, "/")
		if subPrefix == "" {
			continue
		}
		fullID := bucket + "/" + subPrefix
		if r.DefaultBucket != "" {
			fullID = subPrefix
		}
		if !seen[fullID] {
			seen[fullID] = true
			folders = append(folders, map[string]any{
				"id": fullID, "fld_id": fullID, "name": path.Base(subPrefix), "code": fullID,
			})
		}
	}
	return folders
}

func (r *CloudflareR2Manager) collectR2Files(bucket, normPrefix string, parsed *r2ListBucketResultV2) []map[string]any {
	files := make([]map[string]any, 0)
	for _, obj := range parsed.Contents {
		if obj.Key == normPrefix || strings.HasSuffix(obj.Key, "/") {
			continue
		}
		fileName := path.Base(obj.Key)
		fullID := bucket + "/" + obj.Key
		if r.DefaultBucket != "" {
			fullID = obj.Key
		}
		files = append(files, map[string]any{
			"file_code": fullID, "id": fullID, "title": fileName, "name": fileName,
			"size": obj.Size, "uploaded": obj.LastModified,
			"download_url": r.presignR2GetURL(bucket, obj.Key, 7*24*time.Hour),
		})
	}
	return files
}

// ListDirectoryPage lists a single page of folders and files inside a Cloudflare R2 / S3-compatible bucket/prefix.
func (r *CloudflareR2Manager) ListDirectoryPage(folderID, pageToken string) (map[string]any, error) {
	if err := r.validateConfig(); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.ListDirectoryPage: r.validateConfig failed: %v", err)
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	bucket, prefix := r.resolveLocation(folderID)
	if bucket == "" {
		return r.listRootBucketsResponse(ctx)
	}
	normPrefix := strings.Trim(prefix, "/")
	if normPrefix != "" {
		normPrefix += "/"
	}
	parsed, err := r.fetchR2ListObjectsV2(ctx, bucket, normPrefix, pageToken)
	if err != nil {
		return nil, err
	}
	folders := r.collectR2Folders(bucket, parsed)
	files := r.collectR2Files(bucket, normPrefix, parsed)
	nextTok := strings.TrimSpace(parsed.NextContinuationToken)
	return buildR2DirectoryResponse(folders, files, nextTok, parsed.IsTruncated && nextTok != ""), nil
}

func (r *CloudflareR2Manager) GetFiles(folderID string) (any, error) {
	dir, err := r.ListDirectory(folderID)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.GetFiles: r.ListDirectory failed: %v", err)
		return nil, err
	}
	res, _ := dir["result"].(map[string]any)
	pg, _ := dir["pagination"].(config.PaginationMeta)
	files, _ := res["files"].([]map[string]any)
	return config.NewPaginatedList(files, len(files), pg.NextToken, pg.HasMore), nil
}

func (r *CloudflareR2Manager) GetFolders(folderID string) (any, error) {
	dir, err := r.ListDirectory(folderID)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.GetFolders: r.ListDirectory failed: %v", err)
		return nil, err
	}
	res, _ := dir["result"].(map[string]any)
	pg, _ := dir["pagination"].(config.PaginationMeta)
	folders, _ := res["folders"].([]map[string]any)
	return config.NewPaginatedList(folders, len(folders), pg.NextToken, pg.HasMore), nil
}

func (r *CloudflareR2Manager) CreateFolder(parentID string, name string) error {
	if err := r.validateConfig(); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.CreateFolder: r.validateConfig failed: %v", err)
		return err
	}
	trimmedName := strings.Trim(strings.TrimSpace(name), "/")
	if trimmedName == "" {
		return fmt.Errorf("folder name is required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	bucket, prefix := r.resolveLocation(parentID)
	httpClient := &http.Client{Timeout: 30 * time.Second}

	// If at root without a bucket, create a new bucket
	if bucket == "" {
		putBucketURL := fmt.Sprintf("%s/%s", r.Endpoint, url.PathEscape(trimmedName))
		var bodyBytes []byte
		lc := strings.TrimSpace(r.LocationConstraint)
		if lc != "" && !strings.EqualFold(lc, "us-east-1") && !strings.EqualFold(lc, "auto") {
			type createBucketConfig struct {
				XMLName            xml.Name `xml:"http://s3.amazonaws.com/doc/2006-03-01/ CreateBucketConfiguration"`
				LocationConstraint string   `xml:"LocationConstraint"`
			}
			if encoded, mErr := xml.Marshal(createBucketConfig{LocationConstraint: lc}); mErr == nil {
				bodyBytes = encoded
			}
		}
		var bodyReader io.Reader
		if len(bodyBytes) > 0 {
			bodyReader = bytes.NewReader(bodyBytes)
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPut, putBucketURL, bodyReader)
		if err != nil {
			logger.Errorf("[CloudflareR2] CloudflareR2Manager.CreateFolder: http.NewRequestWithContext failed: %v", err)
			return err
		}
		if len(bodyBytes) > 0 {
			req.ContentLength = int64(len(bodyBytes))
			req.Header.Set("Content-Type", "application/xml")
		}
		r.signR2Request(req, sha256Hex(bodyBytes))

		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[CloudflareR2] CloudflareR2Manager.CreateFolder: httpClient.Do failed: %v", err)
			return fmt.Errorf("s3 CreateBucket failed: %w", err)
		}
		defer resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			b, _ := io.ReadAll(resp.Body)
			return fmt.Errorf("s3 CreateBucket error (%d): %s", resp.StatusCode, string(b))
		}
		return nil
	}

	// Inside a bucket: create a zero-byte folder marker object "<prefix>/<name>/"
	folderKey := trimmedName + "/"
	if prefix != "" {
		folderKey = strings.Trim(prefix, "/") + "/" + trimmedName + "/"
	}

	putMarkerURL := fmt.Sprintf("%s/%s/%s", r.Endpoint, url.PathEscape(bucket), escapeS3KeyPath(folderKey))
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, putMarkerURL, nil)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.CreateFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.ContentLength = 0
	req.Header.Set("Content-Type", "application/x-directory")
	r.signR2Request(req, sha256Hex(nil))

	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.CreateFolder: httpClient.Do failed: %v", err)
		return fmt.Errorf("cloudflare_r2 CreateFolder marker failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("cloudflare_r2 CreateFolder error (%d): %s", resp.StatusCode, string(b))
	}
	return nil
}

func (r *CloudflareR2Manager) deleteObject(ctx context.Context, bucket, key string) error {
	delURL := fmt.Sprintf("%s/%s/%s", r.Endpoint, url.PathEscape(bucket), escapeS3KeyPath(key))
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, delURL, nil)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.deleteObject: http.NewRequestWithContext failed: %v", err)
		return err
	}
	r.signR2Request(req, sha256Hex(nil))

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.deleteObject: httpClient.Do failed: %v", err)
		return fmt.Errorf("cloudflare_r2 DeleteObject failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("cloudflare_r2 DeleteObject error (%d): %s", resp.StatusCode, string(b))
	}
	return nil
}

func (r *CloudflareR2Manager) DeleteFile(fileID string) error {
	if err := r.validateConfig(); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.DeleteFile: r.validateConfig failed: %v", err)
		return err
	}
	bucket, key := r.resolveLocation(fileID)
	if bucket == "" || key == "" {
		return fmt.Errorf("valid bucket and object key are required to delete a file")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	return r.deleteObject(ctx, bucket, key)
}

func (r *CloudflareR2Manager) DeleteFolder(folderID string) error {
	if err := r.validateConfig(); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.DeleteFolder: r.validateConfig failed: %v", err)
		return err
	}
	bucket, prefix := r.resolveLocation(folderID)
	if bucket == "" {
		return fmt.Errorf("bucket name is required to delete folder")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	if prefix == "" {
		// Attempt to delete empty bucket
		delBucketURL := fmt.Sprintf("%s/%s", r.Endpoint, url.PathEscape(bucket))
		req, err := http.NewRequestWithContext(ctx, http.MethodDelete, delBucketURL, nil)
		if err != nil {
			logger.Errorf("[CloudflareR2] CloudflareR2Manager.DeleteFolder: http.NewRequestWithContext failed: %v", err)
			return err
		}
		r.signR2Request(req, sha256Hex(nil))
		httpClient := &http.Client{Timeout: 30 * time.Second}
		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[CloudflareR2] CloudflareR2Manager.DeleteFolder: httpClient.Do failed: %v", err)
			return err
		}
		defer resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			b, _ := io.ReadAll(resp.Body)
			return fmt.Errorf("cloudflare_r2 DeleteBucket error (%d): %s", resp.StatusCode, string(b))
		}
		return nil
	}

	normPrefix := strings.Trim(prefix, "/") + "/"
	q := url.Values{}
	q.Set("list-type", "2")
	q.Set("prefix", normPrefix)

	listURL := fmt.Sprintf("%s/%s?%s", r.Endpoint, url.PathEscape(bucket), q.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, listURL, nil)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.DeleteFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	r.signR2Request(req, sha256Hex(nil))

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.DeleteFolder: httpClient.Do failed: %v", err)
		return err
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()

	var parsed r2ListBucketResultV2
	if err := xml.Unmarshal(body, &parsed); err == nil {
		for _, obj := range parsed.Contents {
			_ = r.deleteObject(ctx, bucket, obj.Key)
		}
	}
	_ = r.deleteObject(ctx, bucket, normPrefix)
	return nil
}

func (r *CloudflareR2Manager) copyObject(ctx context.Context, bucket, srcKey, dstKey string) error {
	copyURL := fmt.Sprintf("%s/%s/%s", r.Endpoint, url.PathEscape(bucket), escapeS3KeyPath(dstKey))
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, copyURL, nil)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.copyObject: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("x-amz-copy-source", "/"+url.PathEscape(bucket)+"/"+escapeS3KeyPath(srcKey))
	r.signR2Request(req, sha256Hex(nil))

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.copyObject: httpClient.Do failed: %v", err)
		return fmt.Errorf("cloudflare_r2 CopyObject failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("cloudflare_r2 CopyObject error (%d): %s", resp.StatusCode, string(b))
	}
	return nil
}

func (r *CloudflareR2Manager) RenameFile(fileID string, newName string) error {
	if err := r.validateConfig(); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.RenameFile: r.validateConfig failed: %v", err)
		return err
	}
	trimmedNew := strings.Trim(strings.TrimSpace(newName), "/")
	if trimmedNew == "" {
		return fmt.Errorf("newName is required")
	}
	bucket, srcKey := r.resolveLocation(fileID)
	if bucket == "" || srcKey == "" {
		return fmt.Errorf("valid bucket and object key are required to rename a file")
	}

	parentDir := path.Dir(srcKey)
	dstKey := trimmedNew
	if parentDir != "." && parentDir != "/" {
		dstKey = strings.Trim(parentDir, "/") + "/" + trimmedNew
	}
	if dstKey == srcKey {
		return nil
	}

	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	if err := r.copyObject(ctx, bucket, srcKey, dstKey); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.RenameFile: r.copyObject failed: %v", err)
		return err
	}
	return r.deleteObject(ctx, bucket, srcKey)
}

func (r *CloudflareR2Manager) RenameFolder(folderID string, newName string) error {
	if err := r.validateConfig(); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.RenameFolder: r.validateConfig failed: %v", err)
		return err
	}
	trimmedNew := strings.Trim(strings.TrimSpace(newName), "/")
	if trimmedNew == "" {
		return fmt.Errorf("newName is required")
	}
	bucket, srcPrefix := r.resolveLocation(folderID)
	if bucket == "" || srcPrefix == "" {
		return fmt.Errorf("cannot rename bucket root; select a folder inside a bucket")
	}

	parentDir := path.Dir(strings.Trim(srcPrefix, "/"))
	dstPrefix := trimmedNew
	if parentDir != "." && parentDir != "/" {
		dstPrefix = strings.Trim(parentDir, "/") + "/" + trimmedNew
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	oldPrefixSlash := strings.Trim(srcPrefix, "/") + "/"
	newPrefixSlash := strings.Trim(dstPrefix, "/") + "/"

	q := url.Values{}
	q.Set("list-type", "2")
	q.Set("prefix", oldPrefixSlash)

	listURL := fmt.Sprintf("%s/%s?%s", r.Endpoint, url.PathEscape(bucket), q.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, listURL, nil)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.RenameFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	r.signR2Request(req, sha256Hex(nil))

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.RenameFolder: httpClient.Do failed: %v", err)
		return err
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()

	var parsed r2ListBucketResultV2
	if err := xml.Unmarshal(body, &parsed); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.RenameFolder: xml.Unmarshal failed: %v", err)
		return err
	}

	for _, obj := range parsed.Contents {
		rel := strings.TrimPrefix(obj.Key, oldPrefixSlash)
		newKey := newPrefixSlash + rel
		if err := r.copyObject(ctx, bucket, obj.Key, newKey); err != nil {
			logger.Errorf("[CloudflareR2] CloudflareR2Manager.RenameFolder: r.copyObject failed: %v", err)
			return err
		}
		_ = r.deleteObject(ctx, bucket, obj.Key)
	}
	return nil
}

func (r *CloudflareR2Manager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("r2_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return r.UploadFileFromFile(tmpFile, "", nil)
}

func (r *CloudflareR2Manager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return r.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

type r2InitiateMultipartResult struct {
	XMLName  xml.Name `xml:"InitiateMultipartUploadResult"`
	Bucket   string   `xml:"Bucket"`
	Key      string   `xml:"Key"`
	UploadID string   `xml:"UploadId"`
}

type r2CompletePart struct {
	XMLName    xml.Name `xml:"Part"`
	PartNumber int      `xml:"PartNumber"`
	ETag       string   `xml:"ETag"`
}

type r2CompleteMultipartUpload struct {
	XMLName xml.Name         `xml:"CompleteMultipartUpload"`
	Parts   []r2CompletePart `xml:"Part"`
}

// UploadFileFromFileWithContext uploads a local file to Cloudflare R2 using single-part PUT for files <= 20 MiB
// and S3 Multipart Upload (16 MiB parts) for larger files, modeled after https://rclone.org/s3/#cloudflare-r2.
func (r *CloudflareR2Manager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	if err := r.validateConfig(); err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: r.validateConfig failed: %v", err)
		return nil, err
	}

	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)

	bucket, objectKey, baseObjectURL, err := r.resolveR2UploadTarget(ctx, folderID, fileName)
	if err != nil {
		return nil, err
	}

	mimeType := RcloneMimeType(fileName)
	startTime := time.Now()
	progressTracker := &progress.HostProgressReader{
		HostName:   "CloudflareR2",
		Total:      fileSize,
		StartTime:  startTime,
		LastReport: startTime,
		ProgressFn: progressFn,
	}

	if fileSize <= r2SinglePartMaxSize {
		err = r.uploadSinglePart(ctx, baseObjectURL, mimeType, file, fileSize, progressTracker)
	} else {
		err = r.uploadMultipart(ctx, baseObjectURL, mimeType, file, fileSize, progressTracker)
	}
	if err != nil {
		return nil, err
	}

	fileCode := bucket + "/" + objectKey
	if r.DefaultBucket != "" {
		fileCode = objectKey
	}
	shareURL := r.presignR2GetURL(bucket, objectKey, 7*24*time.Hour)
	logger.Infof("[CloudflareR2] Upload completed: %s (Bucket=%s, Key=%s)", fileName, bucket, objectKey)

	return map[string]any{
		"status":   200,
		"filecode": fileCode,
		"filename": fileName,
		"url":      shareURL,
	}, nil
}

func (r *CloudflareR2Manager) resolveR2UploadTarget(ctx context.Context, folderID, fileName string) (string, string, string, error) {
	bucket, prefix := r.resolveLocation(folderID)
	if bucket == "" {
		// If no bucket was specified in RootFolderID or folderID, try discovering the first bucket in the account
		buckets, bErr := r.listBuckets(ctx)
		if bErr == nil && len(buckets) > 0 {
			bucket = buckets[0]
		} else {
			return "", "", "", fmt.Errorf("cloudflare_r2 bucket name is required: set a Bucket Name in Host Manager (Root Folder / Bucket) or select a bucket folder")
		}
	}

	objectKey := fileName
	if prefix != "" {
		objectKey = strings.Trim(prefix, "/") + "/" + fileName
	}
	baseObjectURL := fmt.Sprintf("%s/%s/%s", r.Endpoint, url.PathEscape(bucket), escapeS3KeyPath(objectKey))
	return bucket, objectKey, baseObjectURL, nil
}

func (r *CloudflareR2Manager) uploadSinglePart(ctx context.Context, baseObjectURL, mimeType string, file *os.File, fileSize int64, tracker *progress.HostProgressReader) error {
	tracker.Reader = file
	putReq, err := http.NewRequestWithContext(ctx, http.MethodPut, baseObjectURL, tracker)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return err
	}
	putReq.ContentLength = fileSize
	putReq.Header.Set("Content-Type", mimeType)
	r.signR2Request(putReq, r2UnsignedPayloadHash)

	putResp, err := r.Client.Do(putReq)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: r.Client.Do failed: %v", err)
		return fmt.Errorf("cloudflare_r2 PutObject failed: %w", err)
	}
	putBody, _ := io.ReadAll(putResp.Body)
	putResp.Body.Close()

	if putResp.StatusCode < 200 || putResp.StatusCode >= 300 {
		return fmt.Errorf("cloudflare_r2 PutObject error (%d): %s", putResp.StatusCode, string(putBody))
	}
	return nil
}

func (r *CloudflareR2Manager) uploadMultipart(ctx context.Context, baseObjectURL, mimeType string, file *os.File, fileSize int64, tracker *progress.HostProgressReader) error {
	uploadID, err := r.initiateMultipartUpload(ctx, baseObjectURL, mimeType)
	if err != nil {
		return err
	}

	multipartCompleted := false
	defer func() {
		if !multipartCompleted && uploadID != "" {
			r.abortMultipartUpload(baseObjectURL, uploadID)
		}
	}()

	completedParts, err := r.uploadMultipartParts(ctx, baseObjectURL, uploadID, file, fileSize, tracker)
	if err != nil {
		return err
	}

	if err := r.completeMultipartUpload(ctx, baseObjectURL, uploadID, completedParts); err != nil {
		return err
	}
	multipartCompleted = true
	return nil
}

func (r *CloudflareR2Manager) initiateMultipartUpload(ctx context.Context, baseObjectURL, mimeType string) (string, error) {
	initReq, err := http.NewRequestWithContext(ctx, http.MethodPost, baseObjectURL+"?uploads=", nil)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	initReq.Header.Set("Content-Type", mimeType)
	r.signR2Request(initReq, sha256Hex(nil))

	initResp, err := r.Client.Do(initReq)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: r.Client.Do failed: %v", err)
		return "", fmt.Errorf("cloudflare_r2 CreateMultipartUpload failed: %w", err)
	}
	initBody, _ := io.ReadAll(initResp.Body)
	initResp.Body.Close()

	if initResp.StatusCode < 200 || initResp.StatusCode >= 300 {
		return "", fmt.Errorf("cloudflare_r2 CreateMultipartUpload error (%d): %s", initResp.StatusCode, string(initBody))
	}

	var initMP r2InitiateMultipartResult
	if err := xml.Unmarshal(initBody, &initMP); err != nil || initMP.UploadID == "" {
		return "", fmt.Errorf("cloudflare_r2 failed to parse UploadId: %s", string(initBody))
	}
	return initMP.UploadID, nil
}

func (r *CloudflareR2Manager) abortMultipartUpload(baseObjectURL, uploadID string) {
	abortCtx, abortCancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer abortCancel()

	abortURL := fmt.Sprintf("%s?uploadId=%s", baseObjectURL, url.QueryEscape(uploadID))
	if abortReq, aErr := http.NewRequestWithContext(abortCtx, http.MethodDelete, abortURL, nil); aErr == nil {
		r.signR2Request(abortReq, sha256Hex(nil))
		if abortResp, dErr := r.Client.Do(abortReq); dErr == nil {
			_, _ = io.Copy(io.Discard, abortResp.Body)
			abortResp.Body.Close()
		}
	}
}

func (r *CloudflareR2Manager) uploadMultipartParts(ctx context.Context, baseObjectURL, uploadID string, file *os.File, fileSize int64, tracker *progress.HostProgressReader) ([]r2CompletePart, error) {
	var completedParts []r2CompletePart
	var offset int64
	partNum := 1

	for offset < fileSize {
		chunkLen := int64(r2MultipartChunkSize)
		if offset+chunkLen > fileSize {
			chunkLen = fileSize - offset
		}

		part, err := r.uploadMultipartPart(ctx, baseObjectURL, uploadID, partNum, file, offset, chunkLen, tracker)
		if err != nil {
			return nil, err
		}
		completedParts = append(completedParts, part)

		offset += chunkLen
		partNum++
	}
	return completedParts, nil
}

func (r *CloudflareR2Manager) uploadMultipartPart(ctx context.Context, baseObjectURL, uploadID string, partNum int, file *os.File, offset, chunkLen int64, tracker *progress.HostProgressReader) (r2CompletePart, error) {
	tracker.Reader = io.NewSectionReader(file, offset, chunkLen)

	partURL := fmt.Sprintf("%s?partNumber=%d&uploadId=%s", baseObjectURL, partNum, url.QueryEscape(uploadID))
	partReq, err := http.NewRequestWithContext(ctx, http.MethodPut, partURL, tracker)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return r2CompletePart{}, err
	}
	partReq.ContentLength = chunkLen
	partReq.Header.Set("Content-Type", "application/octet-stream")
	r.signR2Request(partReq, r2UnsignedPayloadHash)

	partResp, err := r.Client.Do(partReq)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: r.Client.Do failed: %v", err)
		return r2CompletePart{}, fmt.Errorf("cloudflare_r2 UploadPart %d failed: %w", partNum, err)
	}
	partBody, _ := io.ReadAll(partResp.Body)
	partResp.Body.Close()

	if partResp.StatusCode < 200 || partResp.StatusCode >= 300 {
		return r2CompletePart{}, fmt.Errorf("cloudflare_r2 UploadPart %d error (%d): %s", partNum, partResp.StatusCode, string(partBody))
	}

	return r2CompletePart{
		PartNumber: partNum,
		ETag:       strings.TrimSpace(partResp.Header.Get("ETag")),
	}, nil
}

func (r *CloudflareR2Manager) completeMultipartUpload(ctx context.Context, baseObjectURL, uploadID string, completedParts []r2CompletePart) error {
	completeXML, err := xml.Marshal(r2CompleteMultipartUpload{Parts: completedParts})
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: xml.Marshal failed: %v", err)
		return err
	}
	completeURL := fmt.Sprintf("%s?uploadId=%s", baseObjectURL, url.QueryEscape(uploadID))
	compReq, err := http.NewRequestWithContext(ctx, http.MethodPost, completeURL, bytes.NewReader(completeXML))
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return err
	}
	compReq.ContentLength = int64(len(completeXML))
	compReq.Header.Set("Content-Type", "application/xml")
	r.signR2Request(compReq, sha256Hex(completeXML))

	compResp, err := r.Client.Do(compReq)
	if err != nil {
		logger.Errorf("[CloudflareR2] CloudflareR2Manager.UploadFileFromFileWithContext: r.Client.Do failed: %v", err)
		return fmt.Errorf("cloudflare_r2 CompleteMultipartUpload failed: %w", err)
	}
	compBody, _ := io.ReadAll(compResp.Body)
	compResp.Body.Close()

	if compResp.StatusCode < 200 || compResp.StatusCode >= 300 {
		return fmt.Errorf("cloudflare_r2 CompleteMultipartUpload error (%d): %s", compResp.StatusCode, string(compBody))
	}
	return nil
}

// Unused helper guard if hmac/sha256 are needed directly in this file.
var _ = hmac.New
var _ = sha256.New

func hmacSHA256(key []byte, data string) []byte   { return crypto.HmacSHA256(key, data) }
func sha256Hex(data []byte) string                { return crypto.Sha256Hex(data) }
func revealRcloneSecret(obscured string) string   { return obscure.Reveal(obscured) }
func RcloneMimeType(filePathOrName string) string { return pacer.RcloneMimeType(filePathOrName) }

func (r *CloudflareR2Manager) ValidateConfig() error { return r.validateConfig() }
func (r *CloudflareR2Manager) ResolveLocation(id string) (string, string) {
	return r.resolveLocation(id)
}
// PresignGetURL builds a presigned S3 GET URL valid for expires duration (up to 7 days).
func (r *CloudflareR2Manager) PresignGetURL(bucket, key string, expires time.Duration) string {
	return r.presignR2GetURL(bucket, key, expires)
}

func (r *CloudflareR2Manager) SignR2Request(req *http.Request, payloadHash string) {
	r.signR2Request(req, payloadHash)
}
func (r *CloudflareR2Manager) EscapeS3KeyPath(k string) string { return escapeS3KeyPath(k) }

const R2UnsignedPayloadHash = r2UnsignedPayloadHash
