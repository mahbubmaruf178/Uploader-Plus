package dropbox

import (
	"strings"
	"testing"
)

func TestDropboxAuthURLAndSecret(t *testing.T) {
	sec := defaultDropboxClientSecret()
	if sec == "" {
		t.Fatalf("expected revealed rclone dropbox client secret to be non-empty")
	}
	u := BuildDropboxAuthURL("", "dbx_state_789")
	if !strings.Contains(u, "redirect_uri=http%3A%2F%2Flocalhost%3A53682%2F") {
		t.Fatalf("expected redirect_uri http://localhost:53682/, got %s", u)
	}
	if !strings.Contains(u, "client_id="+defaultDropboxClientID) {
		t.Fatalf("expected default rclone dropbox client_id in %s", u)
	}
	if !strings.Contains(u, "token_access_type=offline") {
		t.Fatalf("expected token_access_type=offline in %s", u)
	}
}
