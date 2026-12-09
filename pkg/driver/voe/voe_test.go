package voe

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"uploaderplus/internal/config"
)

func TestVOEManager_ConfigInit(t *testing.T) {
	mgr := NewVOEManager("test_voe_api_key_123")
	if mgr.APIKey != "test_voe_api_key_123" {
		t.Fatalf("expected APIKey to match, got %s", mgr.APIKey)
	}

	cfg := config.UploadConfig{
		APIKey: "key_via_api_key",
	}
	mgr2 := NewVOEManagerFromConfig(cfg)
	if mgr2.APIKey != "key_via_api_key" {
		t.Fatalf("expected key_via_api_key, got %s", mgr2.APIKey)
	}

	cfgPass := config.UploadConfig{
		Pass: "fallback_pass_key",
	}
	mgr3 := NewVOEManagerFromConfig(cfgPass)
	if mgr3.APIKey != "fallback_pass_key" {
		t.Fatalf("expected fallback_pass_key, got %s", mgr3.APIKey)
	}
}

func TestVOEListResponse_Unmarshal(t *testing.T) {
	rawJSON := `{
		"status": 200,
		"msg": "OK",
		"result": {
			"folders": [
				{"fld_id": 12345, "name": "Movies", "code": "mv123"}
			],
			"files": [
				{
					"file_code": "abcd1234efgh",
					"title": "sample_video.mp4",
					"size": 104857600,
					"link": "https://voe.sx/abcd1234efgh",
					"uploaded": "2026-11-20 12:00:00"
				}
			]
		}
	}`

	var resp VOEListResponse
	if err := json.Unmarshal([]byte(rawJSON), &resp); err != nil {
		t.Fatalf("failed to unmarshal VOEListResponse: %v", err)
	}

	if resp.Status != 200 {
		t.Fatalf("expected status 200, got %d", resp.Status)
	}
	if len(resp.Result.Folders) != 1 {
		t.Fatalf("expected 1 folder, got %d", len(resp.Result.Folders))
	}
	folder := resp.Result.Folders[0]
	if folder.StringID() != "12345" {
		t.Fatalf("expected folder StringID '12345', got %s", folder.StringID())
	}
	if folder.Name != "Movies" {
		t.Fatalf("expected folder Name 'Movies', got %s", folder.Name)
	}

	if len(resp.Result.Files) != 1 {
		t.Fatalf("expected 1 file, got %d", len(resp.Result.Files))
	}
	file := resp.Result.Files[0]
	if file.Code() != "abcd1234efgh" {
		t.Fatalf("expected Code 'abcd1234efgh', got %s", file.Code())
	}
	if file.DisplayName() != "sample_video.mp4" {
		t.Fatalf("expected DisplayName 'sample_video.mp4', got %s", file.DisplayName())
	}
	if file.Int64Size() != 104857600 {
		t.Fatalf("expected Int64Size 104857600, got %d", file.Int64Size())
	}
}

func TestVOEListResponse_PaginatedFilesObject(t *testing.T) {
	// VOE.sx official API response format where files is a paginated object
	paginatedJSON := `{
		"server_time": "2026-11-21 12:00:00",
		"msg": "OK",
		"message": "successful.",
		"status": 200,
		"success": true,
		"result": {
			"folders": [
				{
					"fld_id": 101,
					"name": "Series"
				}
			],
			"files": {
				"current_page": 1,
				"data": [
					{
						"file_code": "voe123xyz789",
						"name": "episode_1.mp4",
						"title": "Episode 1",
						"views": 42,
						"uploaded": "2026-11-21 10:00:00",
						"length": 1420,
						"file_size": 524288000,
						"link": "https://voe.sx/voe123xyz789",
						"link_embed": "https://voe.sx/e/voe123xyz789"
					}
				],
				"first_page_url": "https://voe.sx/api/folder/list?page=1",
				"from": 1,
				"last_page": 1,
				"per_page": 100,
				"total": 1
			}
		}
	}`

	var resp VOEListResponse
	if err := json.Unmarshal([]byte(paginatedJSON), &resp); err != nil {
		t.Fatalf("failed to unmarshal VOEListResponse with paginated files object: %v", err)
	}

	if resp.Status != 200 {
		t.Fatalf("expected status 200, got %d", resp.Status)
	}
	if len(resp.Result.Folders) != 1 {
		t.Fatalf("expected 1 folder, got %d", len(resp.Result.Folders))
	}
	if resp.Result.Folders[0].StringID() != "101" {
		t.Fatalf("expected folder ID '101', got %s", resp.Result.Folders[0].StringID())
	}

	if len(resp.Result.Files) != 1 {
		t.Fatalf("expected 1 file, got %d", len(resp.Result.Files))
	}
	file := resp.Result.Files[0]
	if file.Code() != "voe123xyz789" {
		t.Fatalf("expected Code 'voe123xyz789', got %s", file.Code())
	}
	if file.DisplayName() != "Episode 1" {
		t.Fatalf("expected DisplayName 'Episode 1', got %s", file.DisplayName())
	}
	if file.Int64Size() != 524288000 {
		t.Fatalf("expected Int64Size 524288000, got %d", file.Int64Size())
	}
	if file.EmbedLink() != "https://voe.sx/e/voe123xyz789" {
		t.Fatalf("expected EmbedLink 'https://voe.sx/e/voe123xyz789', got %s", file.EmbedLink())
	}
}

func TestVOEManager_EndToEndMock(t *testing.T) {
	var mockServer *httptest.Server
	mockServer = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		switch r.URL.Path {
		case "/upload/server":
			uploadTarget := mockServer.URL + "/upload_node"
			fmt.Fprintf(w, `{"status":200,"msg":"OK","result":{"upload_url":"%s"}}`, uploadTarget)
			return

		case "/upload_node":
			// Handle streaming multipart upload
			err := r.ParseMultipartForm(32 << 20)
			if err != nil {
				w.WriteHeader(http.StatusBadRequest)
				fmt.Fprintf(w, `{"status":400,"msg":"bad form"}`)
				return
			}
			file, _, err := r.FormFile("file")
			if err != nil {
				w.WriteHeader(http.StatusBadRequest)
				fmt.Fprintf(w, `{"status":400,"msg":"missing file"}`)
				return
			}
			_, _ = io.ReadAll(file)
			file.Close()

			fmt.Fprintf(w, `{"status":200,"msg":"OK","result":[{"filecode":"mock_voe_fc_999"}]}`)
			return

		case "/folder/create":
			fmt.Fprintf(w, `{"status":200,"msg":"OK","result":{"fld_id":"888"}}`)
			return

		case "/folder/rename":
			fmt.Fprintf(w, `{"status":200,"msg":"OK"}`)
			return

		case "/folder/delete":
			fmt.Fprintf(w, `{"status":200,"msg":"OK"}`)
			return

		case "/file/rename":
			fmt.Fprintf(w, `{"status":200,"msg":"OK"}`)
			return

		case "/file/delete":
			fmt.Fprintf(w, `{"status":200,"msg":"OK"}`)
			return

		default:
			w.WriteHeader(http.StatusNotFound)
			fmt.Fprintf(w, `{"status":404,"msg":"not found: %s"}`, r.URL.Path)
		}
	}))
	defer mockServer.Close()

	mgr := &VOEManager{
		APIKey:  "dummy_key",
		BaseURL: mockServer.URL,
	}

	// 1. Test GetUploadURL
	uploadNode, err := mgr.GetUploadURL()
	if err != nil {
		t.Fatalf("GetUploadURL failed: %v", err)
	}
	expectedNode := mockServer.URL + "/upload_node"
	if uploadNode != expectedNode {
		t.Fatalf("expected uploadNode %s, got %s", expectedNode, uploadNode)
	}

	// 2. Test CreateFolder
	err = mgr.CreateFolder("", "SubFolder")
	if err != nil {
		t.Fatalf("CreateFolder failed: %v", err)
	}

	// 3. Test RenameFolder
	err = mgr.RenameFolder("888", "RenamedFolder")
	if err != nil {
		t.Fatalf("RenameFolder failed: %v", err)
	}

	// 4. Test RenameFile
	err = mgr.RenameFile("fc123", "new_demo.mp4")
	if err != nil {
		t.Fatalf("RenameFile failed: %v", err)
	}

	// 5. Test DeleteFile
	err = mgr.DeleteFile("fc123")
	if err != nil {
		t.Fatalf("DeleteFile failed: %v", err)
	}

	// 6. Test DeleteFolder
	err = mgr.DeleteFolder("888")
	if err != nil {
		t.Fatalf("DeleteFolder failed: %v", err)
	}

	// 7. Test UploadFileFromFileWithContext
	tmpFile := filepath.Join(t.TempDir(), "test_video.mp4")
	err = os.WriteFile(tmpFile, []byte("fake mp4 content for testing VOE streaming upload"), 0644)
	if err != nil {
		t.Fatalf("failed to create temp file: %v", err)
	}

	res, err := mgr.UploadFileFromFileWithContext(context.Background(), tmpFile, "777", nil)
	if err != nil {
		t.Fatalf("UploadFileFromFileWithContext failed: %v", err)
	}
	resMap, ok := res.(map[string]any)
	if !ok {
		t.Fatalf("expected map[string]any result, got %T", res)
	}
	if resMap["filecode"] != "mock_voe_fc_999" {
		t.Fatalf("expected filecode mock_voe_fc_999, got %v", resMap["filecode"])
	}
	if resMap["url"] != "https://voe.sx/mock_voe_fc_999" {
		t.Fatalf("expected url https://voe.sx/mock_voe_fc_999, got %v", resMap["url"])
	}

	// 5. Test new response format with {"success":true,"file":{"file_code":"h1iuznhcx3tp"}}
	var mockServer2 *httptest.Server
	mockServer2 = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/upload/server":
			fmt.Fprintf(w, `{"status":200,"msg":"OK","result":"%s/upload_node"}`, mockServer2.URL)
			return
		case "/upload_node":
			fmt.Fprintf(w, `{"success":true,"message":"File has been uploaded successfully.","file":{"id":94636038,"file_code":"h1iuznhcx3tp","file_title":"test.mp4","encoding_necessary":true}}`)
			return
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockServer2.Close()

	mgr2 := &VOEManager{
		APIKey:  "dummy_key",
		BaseURL: mockServer2.URL,
	}
	res2, err := mgr2.UploadFileFromFileWithContext(context.Background(), tmpFile, "", nil)
	if err != nil {
		t.Fatalf("Upload with new VOE response format failed: %v", err)
	}
	resMap2, ok := res2.(map[string]any)
	if !ok {
		t.Fatalf("expected map[string]any result, got %T", res2)
	}
	if resMap2["filecode"] != "h1iuznhcx3tp" {
		t.Fatalf("expected filecode h1iuznhcx3tp, got %v", resMap2["filecode"])
	}
	if resMap2["url"] != "https://voe.sx/h1iuznhcx3tp" {
		t.Fatalf("expected url https://voe.sx/h1iuznhcx3tp, got %v", resMap2["url"])
	}
}
