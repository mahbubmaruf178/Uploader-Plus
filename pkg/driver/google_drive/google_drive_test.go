package googledrive

import (
	"strings"
	"testing"
)

func TestBuildGoogleDriveAuthURL(t *testing.T) {
	u := BuildGoogleDriveAuthURL("", "test_state_123")
	if !strings.Contains(u, "redirect_uri=http%3A%2F%2F127.0.0.1%3A53682%2F") {
		t.Fatalf("expected redirect_uri http://127.0.0.1:53682/, got %s", u)
	}
	if !strings.Contains(u, "client_id="+defaultGDriveClientID) {
		t.Fatalf("expected default rclone client_id in %s", u)
	}
	if !strings.Contains(u, "state=test_state_123") {
		t.Fatalf("expected state parameter in %s", u)
	}
}
