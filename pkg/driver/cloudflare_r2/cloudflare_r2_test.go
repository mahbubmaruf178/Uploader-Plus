package cloudflarer2

import (
	"strings"
	"testing"
)

func TestCloudflareR2EndpointAndPresign(t *testing.T) {
	ep, bucket := normalizeR2Endpoint("a1b2c3d4e5f60718293a4b5c6d7e8f90")
	if ep != "https://a1b2c3d4e5f60718293a4b5c6d7e8f90.r2.cloudflarestorage.com" || bucket != "" {
		t.Fatalf("unexpected bare account id normalization: ep=%q bucket=%q", ep, bucket)
	}
	ep2, bucket2 := normalizeR2Endpoint("https://a1b2c3d4e5f60718293a4b5c6d7e8f90.r2.cloudflarestorage.com/my-bucket")
	if ep2 != "https://a1b2c3d4e5f60718293a4b5c6d7e8f90.r2.cloudflarestorage.com" || bucket2 != "my-bucket" {
		t.Fatalf("unexpected URL normalization: ep=%q bucket=%q", ep2, bucket2)
	}
	mgr := &CloudflareR2Manager{
		AccessKeyID:     "AKIAIOSFODNN7EXAMPLE",
		SecretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
		Endpoint:        ep,
		Region:          "auto",
	}
	presigned := mgr.presignR2GetURL("videos", "folder/movie.mp4", 3600*1e9)
	if !strings.Contains(presigned, "X-Amz-Signature=") || !strings.Contains(presigned, "/videos/folder/movie.mp4") {
		t.Fatalf("unexpected presigned R2 URL: %s", presigned)
	}
}
