package telegram

import (
	"testing"

	"uploaderplus/internal/config"
)

func TestNormalizeFolderPath(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"", ""},
		{"/", ""},
		{"0", ""},
		{"root", ""},
		{"ROOT", ""},
		{"/Movies/", "Movies"},
		{"  /Movies//Action/2026/ ", "Movies/Action/2026"},
		{`Movies\SciFi\..\Classic`, "Movies/SciFi/Classic"},
	}
	for _, tc := range cases {
		if got := NormalizeFolderPath(tc.in); got != tc.want {
			t.Errorf("NormalizeFolderPath(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestParseAndBuildCaption(t *testing.T) {
	capStr := BuildCaption("Movies/Action", "My Video.mp4")
	folder, name, dir := ParseMessageMeta(capStr)
	if folder != "Movies/Action" {
		t.Fatalf("folder = %q, want %q", folder, "Movies/Action")
	}
	if name != "My Video.mp4" {
		t.Fatalf("name = %q, want %q", name, "My Video.mp4")
	}
	if dir != "" {
		t.Fatalf("dir = %q, want empty", dir)
	}

	f2, n2, d2 := ParseMessageMeta("[FolderDir: Backups/2026/Photos]")
	if f2 != "" || n2 != "" || d2 != "Backups/2026/Photos" {
		t.Fatalf("unexpected folderDir parse: folder=%q name=%q dir=%q", f2, n2, d2)
	}
}

func TestDirectChildFolder(t *testing.T) {
	path, name, ok := directChildFolder("", "Movies/Action/2026")
	if !ok || path != "Movies" || name != "Movies" {
		t.Fatalf("root child = (%q, %q, %v), want (Movies, Movies, true)", path, name, ok)
	}

	path, name, ok = directChildFolder("Movies", "Movies/Action/2026")
	if !ok || path != "Movies/Action" || name != "Action" {
		t.Fatalf("nested child = (%q, %q, %v), want (Movies/Action, Action, true)", path, name, ok)
	}

	if _, _, ok := directChildFolder("Movies", "Movies"); ok {
		t.Fatalf("same folder should not be reported as direct child")
	}
	if _, _, ok := directChildFolder("Movies", "Music/Rock"); ok {
		t.Fatalf("unrelated folder should not be reported as direct child")
	}
}

func TestParseCredentialsAndSessionKey(t *testing.T) {
	cfg := config.UploadConfig{
		Title:        "Personal TG",
		ClientID:     "1234567",
		ClientSecret: "abcdef0123456789abcdef0123456789",
		Username:     "+880 1712-345678",
		RootFolderID: "",
	}
	appID, hash, phone, chat, err := ParseCredentials(cfg)
	if err != nil {
		t.Fatalf("ParseCredentials failed: %v", err)
	}
	if appID != 1234567 || hash != cfg.ClientSecret || phone != "+8801712345678" || chat != "me" {
		t.Fatalf("unexpected parsed creds: id=%d hash=%q phone=%q chat=%q", appID, hash, phone, chat)
	}

	// Renaming title or switching target channel must keep the same session key for the same phone + API ID
	cfg2 := cfg
	cfg2.Title = "Backup Channel"
	cfg2.RootFolderID = "-1001999888777"
	if SessionKey(cfg) != SessionKey(cfg2) {
		t.Fatalf("expected identical SessionKey across title/channel change: %q vs %q", SessionKey(cfg), SessionKey(cfg2))
	}
}

func TestParseMessageID(t *testing.T) {
	if id, err := ParseMessageID("4215"); err != nil || id != 4215 {
		t.Fatalf("ParseMessageID(4215) = (%d, %v)", id, err)
	}
	if id, err := ParseMessageID("msg:99"); err != nil || id != 99 {
		t.Fatalf("ParseMessageID(msg:99) = (%d, %v)", id, err)
	}
	if _, err := ParseMessageID("not-a-number"); err == nil {
		t.Fatalf("expected error for invalid message ID")
	}
}
