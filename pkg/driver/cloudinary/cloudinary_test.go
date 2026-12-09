package cloudinary

import (
	"testing"
	"uploaderplus/internal/config"
)

func TestCloudinarySignatureAndManager(t *testing.T) {
	sig := computeCloudinarySignature(map[string]string{
		"public_id": "sample_video",
		"timestamp": "1315060510",
	}, "abcd")
	if len(sig) != 40 {
		t.Fatalf("expected 40-char hex sha1 signature, got %q", sig)
	}

	mgr := NewCloudinaryManager(&config.UploadConfig{
		APIKey:       "cloudinary://123456:secretkey@mycloud",
		RootFolderID: "uploads/videos",
	})
	if mgr.CloudName != "mycloud" || mgr.APIKey != "123456" || mgr.APISecret != "secretkey" {
		t.Fatalf("unexpected parsed cloudinary credentials: cloud=%q key=%q secret=%q", mgr.CloudName, mgr.APIKey, mgr.APISecret)
	}
}
