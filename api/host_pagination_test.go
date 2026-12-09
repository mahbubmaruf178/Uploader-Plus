package api

import (
	"testing"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/driver/onedrive"
)

func TestNormalizeHostListResponseWithPagination(t *testing.T) {
	raw := &onedrive.OneDriveListResponse{
		Msg:    "OK",
		Status: 200,
		Pagination: config.PaginationMeta{
			NextToken: "https://graph.microsoft.com/v1.0/me/drive/root/children?$skiptoken=abc",
			HasMore:   true,
			Total:     2,
		},
		Result: onedrive.OneDriveListResult{
			Folders: []onedrive.OneDriveFolder{
				{ID: "fld-1", FldID: "fld-1", Name: "Videos", Code: "fld-1"},
			},
			Files: []onedrive.OneDriveFile{
				{ID: "file-1", FileCode: "file-1", Name: "clip.mp4", Title: "clip.mp4", Size: 1024},
			},
		},
	}

	pg, list := normalizeHostListResponse(raw)
	if !pg.HasMore || pg.NextToken == "" {
		t.Fatalf("expected HasMore=true and non-empty NextToken, got %+v", pg)
	}
	if pg.Total != 2 || len(list) != 2 {
		t.Fatalf("expected 2 items, got pg.Total=%d len(list)=%d", pg.Total, len(list))
	}
	if list[0]["type"] != "folder" || list[1]["type"] != "file" {
		t.Fatalf("expected folder then file types, got %v, %v", list[0]["type"], list[1]["type"])
	}
}

func TestNormalizeHostListResponseLegacyAndPaginatedEnvelope(t *testing.T) {
	// Legacy map without pagination
	legacy := map[string]any{
		"status": 200,
		"result": map[string]any{
			"folders": []map[string]any{{"id": "1", "name": "A"}},
			"files":   []map[string]any{{"id": "2", "name": "b.mp4"}},
		},
	}
	pg, list := normalizeHostListResponse(legacy)
	if pg.HasMore || pg.NextToken != "" || pg.Total != 2 || len(list) != 2 {
		t.Fatalf("unexpected legacy normalization: pg=%+v len=%d", pg, len(list))
	}

	// Direct PaginatedList envelope
	direct := config.NewPaginatedList([]map[string]any{{"id": "x", "type": "file"}}, 1, "tok_2", true)
	pg2, list2 := normalizeHostListResponse(direct)
	if !pg2.HasMore || pg2.NextToken != "tok_2" || pg2.Total != 1 || len(list2) != 1 {
		t.Fatalf("unexpected direct PaginatedList normalization: pg=%+v len=%d", pg2, len(list2))
	}
}
