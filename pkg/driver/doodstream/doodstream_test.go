package doodstream

import (
	"strings"
	"testing"
)

func TestParseDoodstreamUploadServerResponse(t *testing.T) {
	// 1. Plain string result
	u, err := parseDoodstreamUploadServerResponse([]byte(`{"msg":"OK","status":200,"result":"https://up1.dood.to/upload/01"}`))
	if err != nil || u != "https://up1.dood.to/upload/01" {
		t.Fatalf("string result failed: url=%q err=%v", u, err)
	}

	// 2. Object result with upload_url or url
	u, err = parseDoodstreamUploadServerResponse([]byte(`{"msg":"OK","status":200,"result":{"upload_url":"https://up2.dood.to/upload/02"}}`))
	if err != nil || u != "https://up2.dood.to/upload/02" {
		t.Fatalf("object upload_url failed: url=%q err=%v", u, err)
	}

	u, err = parseDoodstreamUploadServerResponse([]byte(`{"msg":"OK","status":200,"result":{"url":"https://up3.dood.to/upload/03"}}`))
	if err != nil || u != "https://up3.dood.to/upload/03" {
		t.Fatalf("object url failed: url=%q err=%v", u, err)
	}

	// 3. Error status with empty object result (previously caused misleading json unmarshal error)
	_, err = parseDoodstreamUploadServerResponse([]byte(`{"msg":"Invalid key","status":403,"result":{}}`))
	if err == nil || !strings.Contains(err.Error(), "Invalid key") || !strings.Contains(err.Error(), "403") {
		t.Fatalf("expected API error with 403/Invalid key, got: %v", err)
	}
}
