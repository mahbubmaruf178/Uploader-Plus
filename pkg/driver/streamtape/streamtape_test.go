package streamtape

import "testing"

func TestParseStreamtapeUploadResponse(t *testing.T) {
	newPayload := `{"status":200,"msg":"OK","result":{"id":"abc123XYZ","name":"clip.mp4","url":"https://streamtape.com/v/abc123XYZ/clip.mp4"}}`
	res, err := parseStreamtapeUploadResponse([]byte(newPayload))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res["filecode"] != "abc123XYZ" || res["id"] != "abc123XYZ" || res["filename"] != "clip.mp4" {
		t.Fatalf("unexpected parsed result: %+v", res)
	}
	if res["url"] != "https://streamtape.com/v/abc123XYZ/clip.mp4" {
		t.Fatalf("unexpected url: %v", res["url"])
	}

	legacyPayload := `{"status":200,"msg":"OK","result":{"filecode":"old999","filename":"old.mp4"}}`
	legacy, err := parseStreamtapeUploadResponse([]byte(legacyPayload))
	if err != nil || legacy["filecode"] != "old999" || legacy["url"] != "https://streamtape.com/v/old999" {
		t.Fatalf("unexpected legacy result: %+v err=%v", legacy, err)
	}

	urlOnly := `{"status":200,"msg":"OK","result":{"url":"https://streamtape.com/e/embed42"}}`
	uo, err := parseStreamtapeUploadResponse([]byte(urlOnly))
	if err != nil || uo["filecode"] != "embed42" {
		t.Fatalf("unexpected url-only result: %+v err=%v", uo, err)
	}

	if _, err := parseStreamtapeUploadResponse([]byte(`{"status":403,"msg":"forbidden"}`)); err == nil {
		t.Fatalf("expected error on non-200 status")
	}
}
