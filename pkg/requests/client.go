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

const maxResponseBodyBytes = 32 * 1024 * 1024 // 32 MiB cap

// Request executes an HTTP request with caching, multipart uploads, and pooled connection transport.
func Request(method string, urlStr string, opts ...Params) (*Response, error) {
	var p Params
	if len(opts) > 0 {
		p = opts[0]
	}

	if p.Timeout <= 0 {
		p.Timeout = 30 * time.Second
	}

	upperMethod := strings.ToUpper(method)
	cacheableMethod := (upperMethod == http.MethodGet || upperMethod == http.MethodHead) && len(p.Files) == 0
	if p.CacheTTL == 0 && !p.NoCache && cacheableMethod {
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

	var bodyReader io.Reader
	var rawBodyBytes []byte
	contentType := ""

	if len(p.Files) > 0 {
		pr, pw := io.Pipe()
		defer pr.Close()

		writer := multipart.NewWriter(pw)
		contentType = writer.FormDataContentType()
		bodyReader = pr

		filesCopy := p.Files
		dataCopy := p.Data
		go func() {
			var writeErr error
			defer func() {
				if writeErr != nil {
					_ = writer.Close()
					_ = pw.CloseWithError(writeErr)
				} else if err := writer.Close(); err != nil {
					logger.Errorf("[Requests] Request: writer.Close failed: %v", err)
					_ = pw.CloseWithError(fmt.Errorf("requests: closing multipart writer failed: %w", err))
				} else {
					_ = pw.Close()
				}
			}()

			if dataCopy != nil {
				if v, ok := dataCopy.(map[string]string); ok {
					for field, val := range v {
						if err := writer.WriteField(field, val); err != nil {
							logger.Errorf("[Requests] Request: writer.WriteField failed: %v", err)
							writeErr = fmt.Errorf("requests: writing form field %s failed: %w", field, err)
							return
						}
					}
				}
			}

			for fieldName, fileInput := range filesCopy {
				filename := fileInput.Filename
				if filename == "" && fileInput.Path != "" {
					filename = filepath.Base(fileInput.Path)
				}
				if filename == "" {
					filename = "file"
				}

				if len(fileInput.Content) == 0 && fileInput.Path != "" {
					f, err := os.Open(fileInput.Path)
					if err != nil {
						logger.Errorf("[Requests] Request: os.Open failed: %v", err)
						writeErr = fmt.Errorf("requests: opening file %s failed: %w", fileInput.Path, err)
						return
					}
					part, err := writer.CreateFormFile(fieldName, filename)
					if err != nil {
						_ = f.Close()
						logger.Errorf("[Requests] Request: writer.CreateFormFile failed: %v", err)
						writeErr = fmt.Errorf("requests: creating form file field %s failed: %w", fieldName, err)
						return
					}
					if _, err := io.Copy(part, f); err != nil {
						_ = f.Close()
						logger.Errorf("[Requests] Request: io.Copy failed: %v", err)
						writeErr = fmt.Errorf("requests: streaming file content for %s failed: %w", fieldName, err)
						return
					}
					_ = f.Close()
				} else {
					part, err := writer.CreateFormFile(fieldName, filename)
					if err != nil {
						logger.Errorf("[Requests] Request: writer.CreateFormFile failed: %v", err)
						writeErr = fmt.Errorf("requests: creating form file field %s failed: %w", fieldName, err)
						return
					}
					if _, err := part.Write(fileInput.Content); err != nil {
						logger.Errorf("[Requests] Request: part.Write failed: %v", err)
						writeErr = fmt.Errorf("requests: writing file content for %s failed: %w", fieldName, err)
						return
					}
				}
			}
		}()

	} else if p.JSON != nil {
		jsonBytes, err := json.Marshal(p.JSON)
		if err != nil {
			logger.Errorf("[Requests] Request: json.Marshal failed: %v", err)
			return nil, fmt.Errorf("requests: JSON encoding failed: %w", err)
		}
		if cacheableMethod {
			rawBodyBytes = jsonBytes
		}
		bodyReader = bytes.NewReader(jsonBytes)
		contentType = "application/json; charset=utf-8"

	} else if p.Data != nil {
		switch v := p.Data.(type) {
		case string:
			if cacheableMethod {
				rawBodyBytes = []byte(v)
			}
			bodyReader = strings.NewReader(v)
		case []byte:
			if cacheableMethod {
				rawBodyBytes = v
			}
			bodyReader = bytes.NewReader(v)
		case map[string]string:
			formValues := url.Values{}
			for key, val := range v {
				formValues.Set(key, val)
			}
			encodedForm := formValues.Encode()
			if cacheableMethod {
				rawBodyBytes = []byte(encodedForm)
			}
			bodyReader = strings.NewReader(encodedForm)
			contentType = "application/x-www-form-urlencoded"
		default:
			return nil, fmt.Errorf("requests: unsupported Data type %T", p.Data)
		}
	}

	canCache := cacheableMethod && p.CacheTTL > 0 && !p.NoCache
	var cacheInst KVCache
	cacheKey := ""
	if canCache {
		cacheInst = p.Cache
		if cacheInst == nil {
			cacheInst = getDefaultCache()
		}
		cacheKey = p.CacheKey
		if cacheKey == "" {
			cacheKey = generateCacheKey(upperMethod, targetURL, rawBodyBytes)
		}
		rawBodyBytes = nil
		if cacheKey != "" {
			if cachedResp, found := cacheInst.Get(cacheKey); found {
				return cachedResp, nil
			}
		}
	}
	rawBodyBytes = nil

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
		if p.Timeout == defaultPooledClient.Timeout {
			client = defaultPooledClient
		} else {
			client = &http.Client{
				Transport: defaultPooledTransport,
				Timeout:   p.Timeout,
			}
		}
	}

	resp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[Requests] Request: client.Do failed: %v", err)
		return nil, fmt.Errorf("requests: HTTP execution failed: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, err := io.ReadAll(io.LimitReader(resp.Body, maxResponseBodyBytes))
	if err != nil {
		logger.Errorf("[Requests] Request: io.ReadAll failed: %v", err)
		return nil, fmt.Errorf("requests: reading response body failed: %w", err)
	}
	// Release heavy request/body references on raw response so callers retaining *Response do not pin request buffers.
	resp.Request = nil
	resp.Body = http.NoBody

	responseObj := &Response{
		StatusCode: resp.StatusCode,
		Status:     resp.Status,
		Headers:    resp.Header,
		Body:       bodyBytes,
		URL:        targetURL,
		Raw:        resp,
		FromCache:  false,
	}

	if canCache && cacheInst != nil && cacheKey != "" && responseObj.OK() {
		_ = cacheInst.Set(cacheKey, responseObj, p.CacheTTL)
	}

	return responseObj, nil
}
