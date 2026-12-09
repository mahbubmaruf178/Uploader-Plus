package pcloud

import (
	"strings"
	"testing"
)

func TestPCloudAuthURLAndSecret(t *testing.T) {
	sec := defaultPCloudClientSecret()
	if sec == "" {
		t.Fatalf("expected revealed rclone pcloud client secret to be non-empty")
	}
	u := BuildPCloudAuthURL("", "pcld_state_789")
	if !strings.Contains(u, "redirect_uri=http%3A%2F%2Flocalhost%3A53682%2F") {
		t.Fatalf("expected redirect_uri http://localhost:53682/, got %s", u)
	}
	if !strings.Contains(u, "client_id="+defaultPCloudClientID) {
		t.Fatalf("expected default rclone pcloud client_id in %s", u)
	}
}
