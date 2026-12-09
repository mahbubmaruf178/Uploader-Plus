package requests

import (
	"bytes"
	"context"
	"crypto/md5"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
	"uploaderplus/pkg/logger"
)

// Shared pooled HTTP transport to reuse TCP connections across requests and prevent socket exhaustion.
var defaultPooledTransport = &http.Transport{
	Proxy: http.ProxyFromEnvironment,
	DialContext: (&net.Dialer{
		Timeout:   30 * time.Second,
		KeepAlive: 30 * time.Second,
	}).DialContext,
	ForceAttemptHTTP2:     true,
	MaxIdleConns:          100,
	MaxIdleConnsPerHost:   10,
	IdleConnTimeout:       90 * time.Second,
	TLSHandshakeTimeout:   10 * time.Second,
	ExpectContinueTimeout: 1 * time.Second,
}

var defaultPooledClient = &http.Client{
	Transport: defaultPooledTransport,
	Timeout:   30 * time.Second,
}

// BasicAuth holds credentials for HTTP Basic Authentication.
type BasicAuth struct {
	Username string
	Password string
}

// FileInput defines a file to upload via multipart form.
type FileInput struct {
	Filename string
	Content  []byte
	Path     string
}

// KVCache specifies the interface for key-value HTTP response caching.
type KVCache interface {
	Get(key string) (*Response, bool)
	Set(key string, resp *Response, ttl time.Duration) error
	Delete(key string) error
	Clear() error
	PurgeExpired() error
}

// Params defines configurable options for HTTP requests.
type Params struct {
	Params   map[string]string
	Headers  map[string]string
	JSON     any
	Data     any
	Files    map[string]FileInput
	Auth     *BasicAuth
	Bearer   string
	Timeout  time.Duration
	Context  context.Context
	Client   *http.Client
	CacheTTL time.Duration
	NoCache  bool
	CacheKey string
	Cache    KVCache
}

// Response wraps an HTTP response with convenient helper methods.
type Response struct {
	StatusCode int
	Status     string
	Headers    http.Header
	Body       []byte
	URL        string
	Raw        *http.Response
	FromCache  bool
}

// Text returns the response body as a UTF-8 string.
func (r *Response) Text() string {
	return string(r.Body)
}

// Bytes returns the raw response body bytes.
func (r *Response) Bytes() []byte {
	return r.Body
}

// JSON decodes the response body into the target pointer.
func (r *Response) JSON(v any) error {
	if len(r.Body) == 0 {
		return fmt.Errorf("requests: response body is empty")
	}
	return json.Unmarshal(r.Body, v)
}

// OK returns true if the status code indicates success (200-299).
func (r *Response) OK() bool {
	return r.StatusCode >= 200 && r.StatusCode < 300
}

// RaiseForStatus returns an error if the HTTP status code is not 2xx.
func (r *Response) RaiseForStatus() error {
	if !r.OK() {
		return fmt.Errorf("requests: HTTP error %d (%s): %s", r.StatusCode, r.Status, r.Text())
	}
	return nil
}

// Get executes a GET request.
func Get(urlStr string, opts ...Params) (*Response, error) {
	return Request(http.MethodGet, urlStr, opts...)
}

// Post executes a POST request.
func Post(urlStr string, opts ...Params) (*Response, error) {
	return Request(http.MethodPost, urlStr, opts...)
}

// generateCacheKey computes an MD5 hash of method, URL, and body for lookup indexing.
func generateCacheKey(method, targetURL string, body []byte) string {
	hasher := md5.New()
	hasher.Write([]byte(method))
	hasher.Write([]byte(":"))
	hasher.Write([]byte(targetURL))
	if len(body) > 0 {
		hasher.Write([]byte(":"))
		hasher.Write(body)
	}
	return hex.EncodeToString(hasher.Sum(nil))
}

// Request executes an HTTP request with caching, multipart uploads, and pooled connection transport.
func Request(method string, urlStr string, opts ...Params) (*Response, error) {
	var p Params
	if len(opts) > 0 {
		p = opts[0]
	}

	if p.Timeout <= 0 {
		p.Timeout = 30 * time.Second
	}
	if p.CacheTTL == 0 && !p.NoCache {
		p.CacheTTL = 30 * time.Second
	}

	parsedURL, err := url.Parse(urlStr)
	if err != nil {
		logger.Errorf("[Requests] Request: url.Parse failed: %v", err)
		return nil, fmt.Errorf("requests: invalid URL %q: %w", urlStr, err)
	}

	if len(p.Params) > 0 {
		q := parsedURL.Query()
		for k, v := range p.Params {
			q.Set(k, v)
		}
		parsedURL.RawQuery = q.Encode()
	}

	targetURL := parsedURL.String()
	upperMethod := strings.ToUpper(method)

	var bodyReader io.Reader
	var rawBodyBytes []byte
	contentType := ""

	if len(p.Files) > 0 {
		buf := &bytes.Buffer{}
		writer := multipart.NewWriter(buf)

		if p.Data != nil {
			if v, ok := p.Data.(map[string]string); ok {
				for field, val := range v {
					if err := writer.WriteField(field, val); err != nil {
						logger.Errorf("[Requests] Request: writer.WriteField failed: %v", err)
						return nil, fmt.Errorf("requests: writing form field %s failed: %w", field, err)
					}
				}
			}
		}

		for fieldName, fileInput := range p.Files {
			fileBytes := fileInput.Content
			filename := fileInput.Filename

			if len(fileBytes) == 0 && fileInput.Path != "" {
				b, err := os.ReadFile(fileInput.Path)
				if err != nil {
					logger.Errorf("[Requests] Request: os.ReadFile failed: %v", err)
					return nil, fmt.Errorf("requests: reading file %s failed: %w", fileInput.Path, err)
				}
				fileBytes = b
				if filename == "" {
					filename = filepath.Base(fileInput.Path)
				}
			}

			if filename == "" {
				filename = "file"
			}

			part, err := writer.CreateFormFile(fieldName, filename)
			if err != nil {
				logger.Errorf("[Requests] Request: writer.CreateFormFile failed: %v", err)
				return nil, fmt.Errorf("requests: creating form file field %s failed: %w", fieldName, err)
			}

			if _, err := part.Write(fileBytes); err != nil {
				logger.Errorf("[Requests] Request: part.Write failed: %v", err)
				return nil, fmt.Errorf("requests: writing file content for %s failed: %w", fieldName, err)
			}
		}

		if err := writer.Close(); err != nil {
			logger.Errorf("[Requests] Request: writer.Close failed: %v", err)
			return nil, fmt.Errorf("requests: closing multipart writer failed: %w", err)
		}

		rawBodyBytes = buf.Bytes()
		bodyReader = bytes.NewReader(rawBodyBytes)
		contentType = writer.FormDataContentType()

	} else if p.JSON != nil {
		jsonBytes, err := json.Marshal(p.JSON)
		if err != nil {
			logger.Errorf("[Requests] Request: json.Marshal failed: %v", err)
			return nil, fmt.Errorf("requests: JSON encoding failed: %w", err)
		}
		rawBodyBytes = jsonBytes
		bodyReader = bytes.NewReader(jsonBytes)
		contentType = "application/json; charset=utf-8"

	} else if p.Data != nil {
		switch v := p.Data.(type) {
		case string:
			rawBodyBytes = []byte(v)
			bodyReader = strings.NewReader(v)
		case []byte:
			rawBodyBytes = v
			bodyReader = bytes.NewReader(v)
		case map[string]string:
			formValues := url.Values{}
			for key, val := range v {
				formValues.Set(key, val)
			}
			encodedForm := formValues.Encode()
			rawBodyBytes = []byte(encodedForm)
			bodyReader = strings.NewReader(encodedForm)
			contentType = "application/x-www-form-urlencoded"
		default:
			return nil, fmt.Errorf("requests: unsupported Data type %T", p.Data)
		}
	}

	cacheInst := p.Cache
	if cacheInst == nil {
		cacheInst = getDefaultCache()
	}

	cacheKey := p.CacheKey
	if cacheKey == "" && p.CacheTTL > 0 {
		cacheKey = generateCacheKey(upperMethod, targetURL, rawBodyBytes)
	}

	if p.CacheTTL > 0 && !p.NoCache && cacheKey != "" {
		if cachedResp, found := cacheInst.Get(cacheKey); found {
			return cachedResp, nil
		}
	}

	ctx := p.Context
	if ctx == nil {
		ctx = context.Background()
	}

	req, err := http.NewRequestWithContext(ctx, upperMethod, targetURL, bodyReader)
	if err != nil {
		logger.Errorf("[Requests] Request: http.NewRequestWithContext failed: %v", err)
		return nil, fmt.Errorf("requests: creating request failed: %w", err)
	}

	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}

	for k, v := range p.Headers {
		req.Header.Set(k, v)
	}

	if p.Auth != nil {
		req.SetBasicAuth(p.Auth.Username, p.Auth.Password)
	}

	if p.Bearer != "" {
		req.Header.Set("Authorization", "Bearer "+p.Bearer)
	}

	client := p.Client
	if client == nil {
		client = &http.Client{
			Transport: defaultPooledTransport,
			Timeout:   p.Timeout,
		}
	}

	resp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[Requests] Request: client.Do failed: %v", err)
		return nil, fmt.Errorf("requests: HTTP execution failed: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		logger.Errorf("[Requests] Request: io.ReadAll failed: %v", err)
		return nil, fmt.Errorf("requests: reading response body failed: %w", err)
	}

	responseObj := &Response{
		StatusCode: resp.StatusCode,
		Status:     resp.Status,
		Headers:    resp.Header,
		Body:       bodyBytes,
		URL:        targetURL,
		Raw:        resp,
		FromCache:  false,
	}

	if p.CacheTTL > 0 && cacheKey != "" && responseObj.OK() {
		_ = cacheInst.Set(cacheKey, responseObj, p.CacheTTL)
	}

	return responseObj, nil
}
