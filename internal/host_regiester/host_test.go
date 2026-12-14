package host_regiester

import (
	"testing"
)

func TestHostManagerCreation(t *testing.T) {
	dood := NewDoodstreamManager("dummy_key")
	if dood.APIKey != "dummy_key" {
		t.Errorf("Expected Doodstream API key to be dummy_key")
	}

	tape := NewStreamtapeManager("user", "pass")
	if tape.Login != "user" || tape.APIKey != "pass" {
		t.Errorf("Expected Streamtape credentials to match")
	}
}

func TestS3StorjProtonDriveManagers(t *testing.T) {
	s3Mgr := NewS3Manager(&UploadConfig{
		ClientID:     "AKIAIOSFODNN7EXAMPLE",
		ClientSecret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
		TwoFA:        "us-west-2",
		RootFolderID: "my-bucket/videos",
	})
	if s3Mgr.Region != "us-west-2" || s3Mgr.Endpoint != "https://s3.us-west-2.amazonaws.com" {
		t.Fatalf("unexpected S3 manager region=%q endpoint=%q", s3Mgr.Region, s3Mgr.Endpoint)
	}

	storjMgr := NewStorjManager(&UploadConfig{
		ClientID:     "jx123",
		ClientSecret: "secret456",
		RootFolderID: "storj-bucket",
	})
	if storjMgr.Region != "global" {
		t.Fatalf("unexpected Storj manager region=%q", storjMgr.Region)
	}

	pdMgr := NewProtonDriveManager(&UploadConfig{
		Username:     "user@proton.me",
		DeviceID:     "uid-123",
		RefreshToken: "ref-456",
		Pass:         "acc-789",
	})
	if pdMgr.Username != "user@proton.me" || pdMgr.ClientUID != "uid-123" || pdMgr.RefreshToken != "ref-456" {
		t.Fatalf("unexpected ProtonDrive manager fields: user=%q uid=%q refresh=%q", pdMgr.Username, pdMgr.ClientUID, pdMgr.RefreshToken)
	}
}

func TestCentralDriverRegistryMetadata(t *testing.T) {
	drivers := ListDrivers()
	if len(drivers) != 21 {
		t.Fatalf("expected 21 registered drivers, got %d", len(drivers))
	}

	seen := make(map[string]bool)
	for _, d := range drivers {
		if d.Name == "" || d.DisplayName == "" || d.ShortLabel == "" || d.AccentColor == "" {
			t.Errorf("driver %q has incomplete metadata: %+v", d.Name, d)
		}
		if len(d.Fields) == 0 {
			t.Errorf("driver %q must declare at least one form field", d.Name)
		}
		if d.NewDriver == nil || d.ListFiles == nil {
			t.Errorf("driver %q must provide NewDriver and ListFiles hooks", d.Name)
		}
		if seen[d.Name] {
			t.Errorf("duplicate driver ID %q", d.Name)
		}
		seen[d.Name] = true
	}

	if got := CanonicalHostID("r2"); got != "cloudflare_r2" {
		t.Errorf("expected CanonicalHostID(\"r2\") = \"cloudflare_r2\", got %q", got)
	}
	if got := CanonicalHostID("googledrive"); got != "google_drive" {
		t.Errorf("expected CanonicalHostID(\"googledrive\") = \"google_drive\", got %q", got)
	}
	if got := CanonicalHostID("ftps"); got != "ftp" {
		t.Errorf("expected CanonicalHostID(\"ftps\") = \"ftp\", got %q", got)
	}
	if got := CanonicalHostID("tg"); got != "telegram" {
		t.Errorf("expected CanonicalHostID(\"tg\") = \"telegram\", got %q", got)
	}
}
