package onedrive

import (
	"encoding/json"
	"strings"
	"testing"
	"uploaderplus/internal/config"
)

func TestBuildOneDriveAuthURLAndSecret(t *testing.T) {
	sec := defaultOneDriveClientSecret()
	if sec == "" {
		t.Fatalf("expected revealed rclone onedrive client secret to be non-empty")
	}
	u := BuildOneDriveAuthURL("", "od_state_456")
	if !strings.Contains(u, "redirect_uri=http%3A%2F%2Flocalhost%3A53682%2F") {
		t.Fatalf("expected redirect_uri http://localhost:53682/, got %s", u)
	}
	if !strings.Contains(u, "client_id="+defaultOneDriveClientID) {
		t.Fatalf("expected default rclone onedrive client_id in %s", u)
	}
	if !strings.Contains(u, "state=od_state_456") {
		t.Fatalf("expected state parameter in %s", u)
	}
}

func TestOneDrivePaginatedListJSONShape(t *testing.T) {
	files := []OneDriveFile{
		{ID: "f1", Name: "sample.mp4", Size: 2048},
	}
	env := config.NewPaginatedList(files, len(files), "https://graph.microsoft.com/v1.0/me/drive/root/children?$skiptoken=xyz", true)
	raw, err := json.Marshal(env)
	if err != nil {
		t.Fatalf("json.Marshal failed: %v", err)
	}
	var parsed struct {
		Pagination struct {
			NextToken string `json:"next_token"`
			HasMore   bool   `json:"has_more"`
			Total     int    `json:"total"`
		} `json:"pagination"`
		List []OneDriveFile `json:"list"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		t.Fatalf("json.Unmarshal failed: %v", err)
	}
	if !parsed.Pagination.HasMore || parsed.Pagination.NextToken == "" || parsed.Pagination.Total != 1 || len(parsed.List) != 1 {
		t.Fatalf("unexpected paginated envelope JSON: %s", string(raw))
	}
}
