package mixdrop

import (
	"testing"
	"uploaderplus/internal/config"
)

func TestMixdropManager(t *testing.T) {
	mgr := NewMixdropManager("user@test.com", "mixdrop_api_key_123")
	if mgr.Email != "user@test.com" || mgr.APIKey != "mixdrop_api_key_123" {
		t.Errorf("Expected Mixdrop credentials to match")
	}
	if mgr.UploadURL != defaultMixdropUploadURL {
		t.Errorf("Expected default upload URL %s, got %s", defaultMixdropUploadURL, mgr.UploadURL)
	}

	cfg := config.UploadConfig{
		Email:  "cfg@test.com",
		APIKey: "key_abc",
	}
	mgrCfg := NewMixdropManagerFromConfig(cfg)
	if mgrCfg.Email != "cfg@test.com" || mgrCfg.APIKey != "key_abc" {
		t.Errorf("Expected Mixdrop credentials from config to match")
	}

	cfgUser := config.UploadConfig{
		Username: "user_fallback@test.com",
		APIKey:   "key_def",
	}
	mgrUser := NewMixdropManagerFromConfig(cfgUser)
	if mgrUser.Email != "user_fallback@test.com" {
		t.Errorf("Expected Mixdrop email fallback to username, got %s", mgrUser.Email)
	}
}
