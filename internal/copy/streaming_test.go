package copy

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestDirectPipeStreaming(t *testing.T) {
	// 1. Create a dummy source HTTP server serving a test video payload
	payloadData := []byte("STREAMING_CLOUD_TO_CLOUD_COPY_VIDEO_PAYLOAD_TEST_DATA_123456789")
	srcServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "video/mp4")
		w.Header().Set("Content-Length", fmt.Sprintf("%d", len(payloadData)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payloadData)
	}))
	defer srcServer.Close()

	// 2. Open source stream
	req := CopyFileRequest{
		SrcHostname: "custom",
		DownloadURL: srcServer.URL + "/video.mp4",
		FileName:    "test_video.mp4",
		DstHostname: "custom_dest",
	}

	stream, size, err := OpenHostDownloadStream(context.Background(), req)
	if err != nil {
		t.Fatalf("OpenHostDownloadStream failed: %v", err)
	}
	defer stream.Close()

	if size != int64(len(payloadData)) {
		t.Fatalf("expected stream size %d, got %d", len(payloadData), size)
	}

	// 3. Pipe stream to a destination without local disk storage
	pr, pw := io.Pipe()
	go func() {
		defer pw.Close()
		_, _ = io.Copy(pw, stream)
	}()

	var receivedBuf bytes.Buffer
	_, copyErr := io.Copy(&receivedBuf, pr)
	if copyErr != nil {
		t.Fatalf("failed reading pipe: %v", copyErr)
	}

	if !bytes.Equal(receivedBuf.Bytes(), payloadData) {
		t.Fatalf("transferred data does not match payload")
	}
}

func TestRejectHTMLAndJSONErrorPayloadsOnBinaryCopy(t *testing.T) {
	cases := []struct {
		name        string
		contentType string
		body        string
		fileName    string
		wantErr     error
	}{
		{
			name:        "HTML error page with text/html header",
			contentType: "text/html; charset=utf-8",
			body:        "<!DOCTYPE html><html><body><h1>403 Forbidden</h1></body></html>",
			fileName:    "movie.mp4",
			wantErr:     ErrHTMLOrErrorPayload,
		},
		{
			name:        "HTML error page mislabeled as octet-stream",
			contentType: "application/octet-stream",
			body:        "<html><head><title>Just a moment...</title></head><body>Cloudflare</body></html>",
			fileName:    "video.mkv",
			wantErr:     ErrHTMLOrErrorPayload,
		},
		{
			name:        "JSON API error returned with HTTP 200",
			contentType: "application/json",
			body:        `{"status":403,"msg":"Direct download disabled"}`,
			fileName:    "clip.mp4",
			wantErr:     ErrHTMLOrErrorPayload,
		},
		{
			name:        "Genuine HTML file copy is allowed",
			contentType: "text/html",
			body:        "<!DOCTYPE html><html><body>Hello</body></html>",
			fileName:    "index.html",
			wantErr:     nil,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", tc.contentType)
				w.WriteHeader(http.StatusOK)
				_, _ = w.Write([]byte(tc.body))
			}))
			defer srv.Close()

			stream, _, err := OpenHostDownloadStream(context.Background(), CopyFileRequest{
				SrcHostname: "custom",
				DownloadURL: srv.URL + "/" + tc.fileName,
				FileName:    tc.fileName,
			})
			if tc.wantErr != nil {
				if err == nil {
					stream.Close()
					t.Fatalf("expected error %v, got nil", tc.wantErr)
				}
				if !errors.Is(err, tc.wantErr) {
					t.Fatalf("expected errors.Is(err, %v), got: %v", tc.wantErr, err)
				}
				return
			}
			if err != nil {
				t.Fatalf("expected nil error, got: %v", err)
			}
			defer stream.Close()
			got, _ := io.ReadAll(stream)
			if string(got) != tc.body {
				t.Fatalf("expected body %q, got %q", tc.body, string(got))
			}
		})
	}
}

func TestRejectNonDownloadableHostsAndWebViewerURLs(t *testing.T) {
	for _, host := range []string{"doodstream", "voe", "lulustream", "mixdrop", "terabox", "protondrive", "ftp"} {
		_, err := CopyOrMoveFileBetweenHosts(context.Background(), CopyFileRequest{
			SrcHostname: host,
			DstHostname: "google_drive",
			FileID:      "abc123",
			FileName:    "video.mp4",
			DownloadURL: "https://example.com/watch/abc123",
		}, nil)
		if !errors.Is(err, ErrHostDownloadNotSupported) {
			t.Errorf("host %q: expected ErrHostDownloadNotSupported, got: %v", host, err)
		}
	}

	viewerURLs := []string{
		"https://streamtape.com/v/abc123/video.mp4",
		"https://mypikpak.com/drive/all/VN12345",
		"https://mypikpak.com/s/VN12345/item",
		"https://drive.google.com/file/d/123456/view",
		"https://doodstream.com/d/abc123",
		"https://drive.proton.me/u/0/share/link",
	}
	for _, u := range viewerURLs {
		if !isWebViewerURL(u) {
			t.Errorf("expected isWebViewerURL(%q) = true", u)
		}
	}
	if isWebViewerURL("https://cdn.example.com/direct/movie.mp4") {
		t.Errorf("direct CDN URL should not be flagged as web viewer URL")
	}
}
