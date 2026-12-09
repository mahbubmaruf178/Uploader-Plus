package lulustream

import (
	"encoding/json"
	"testing"
	"uploaderplus/internal/config"
)

func TestLulustreamManager(t *testing.T) {
	mgr := NewLulustreamManager("lulu_api_key_456")
	if mgr.APIKey != "lulu_api_key_456" {
		t.Errorf("Expected Lulustream API key to match")
	}

	cfg := config.UploadConfig{
		APIKey: "lulu_key_cfg",
	}
	mgrCfg := NewLulustreamManagerFromConfig(cfg)
	if mgrCfg.APIKey != "lulu_key_cfg" {
		t.Errorf("Expected Lulustream API key from config to match")
	}

	cfgPass := config.UploadConfig{
		Pass: "lulu_pass_fallback",
	}
	mgrPass := NewLulustreamManagerFromConfig(cfgPass)
	if mgrPass.APIKey != "lulu_pass_fallback" {
		t.Errorf("Expected Lulustream key fallback to Pass, got %s", mgrPass.APIKey)
	}
}

func TestLulustreamListResponse_Unmarshal(t *testing.T) {
	rawJSON := `{"msg":"OK","server_time":"2026-11-18 18:27:31","status":200,"result":{"files":[{"canplay":1,"uploaded":"2026-11-18 17:03:02","fld_id":0,"views":0,"title":"rkprime 26 11 09 honey bunny ba a day with honey bunny 480p","length":1554,"thumbnail":"https://img.lulustream.co/coo64n3yszeh_t.jpg","file_code":"coo64n3yszeh","link":"https://lplaygo.com/coo64n3yszeh","public":1}],"folders":[{"fld_id":100466,"name":"rtgt","code":"qy6eaqs19u"}]},"requests_available":99}`

	var resp LulustreamListResponse
	if err := json.Unmarshal([]byte(rawJSON), &resp); err != nil {
		t.Fatalf("Failed to unmarshal LulustreamListResponse: %v", err)
	}

	if resp.Status != 200 {
		t.Errorf("Expected status 200, got %d", resp.Status)
	}
	if len(resp.Result.Files) != 1 {
		t.Fatalf("Expected 1 file, got %d", len(resp.Result.Files))
	}
	if resp.Result.Files[0].FileCode != "coo64n3yszeh" {
		t.Errorf("Expected file_code coo64n3yszeh, got %s", resp.Result.Files[0].FileCode)
	}
	if len(resp.Result.Folders) != 1 {
		t.Fatalf("Expected 1 folder, got %d", len(resp.Result.Folders))
	}
	if resp.Result.Folders[0].StringID() != "100466" {
		t.Errorf("Expected folder ID 100466, got %s", resp.Result.Folders[0].StringID())
	}
}
