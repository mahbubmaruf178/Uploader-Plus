package s3

import (
	"testing"

	"uploaderplus/internal/config"
)

func TestAll33S3ProvidersCatalog(t *testing.T) {
	all := ListProviders()
	if len(all) != 33 {
		t.Fatalf("expected 33 S3-compatible providers, got %d", len(all))
	}

	seen := make(map[string]bool)
	for _, p := range all {
		if p.ID == "" || p.Name == "" || p.EndpointPlaceholder == "" {
			t.Errorf("incomplete provider spec: %+v", p)
		}
		if seen[p.ID] {
			t.Errorf("duplicate S3 provider ID %q", p.ID)
		}
		seen[p.ID] = true

		if p.ID == "aws" && p.EndpointRequired {
			t.Errorf("Amazon S3 should not require custom endpoint")
		}
		if p.ID != "aws" && !p.EndpointRequired {
			t.Errorf("provider %q should require endpoint", p.ID)
		}
		wantLoc := p.ID == "chinamobile" || p.ID == "qiniu"
		if p.LocationConstraintRequired != wantLoc {
			t.Errorf("provider %q LocationConstraintRequired = %v, want %v", p.ID, p.LocationConstraintRequired, wantLoc)
		}
	}
}

func TestS3ManagerFieldMappingAndValidation(t *testing.T) {
	// 1. Host Manager form mapping (Host=endpoint, APIKey=access key, Pass=secret, DeviceID=provider, TwoFA=location)
	qiniu := NewS3Manager(&config.UploadConfig{
		DeviceID:     "qiniu",
		Host:         "https://s3.cn-east-1.qiniucs.com",
		APIKey:       "AK_QINIU",
		Pass:         "SK_QINIU",
		TwoFA:        "cn-east-1",
		RootFolderID: "media-bucket",
	})
	if err := qiniu.ValidateConfig(); err != nil {
		t.Fatalf("qiniu valid config rejected: %v", err)
	}
	if qiniu.AccessKeyID != "AK_QINIU" || qiniu.SecretAccessKey != "SK_QINIU" || qiniu.Endpoint != "https://s3.cn-east-1.qiniucs.com" || qiniu.Region != "cn-east-1" {
		t.Fatalf("unexpected qiniu fields: ak=%q ep=%q region=%q", qiniu.AccessKeyID, qiniu.Endpoint, qiniu.Region)
	}

	// 2. Qiniu without Location Constraint must fail validation
	qiniuMissingLoc := NewS3Manager(&config.UploadConfig{
		DeviceID: "qiniu",
		Host:     "https://s3.cn-east-1.qiniucs.com",
		APIKey:   "AK_QINIU",
		Pass:     "SK_QINIU",
	})
	if err := qiniuMissingLoc.ValidateConfig(); err == nil {
		t.Fatalf("expected validation error when Qiniu Location Constraint is missing")
	}

	// 3. China Mobile without Location Constraint must fail validation
	cmMissingLoc := NewS3Manager(&config.UploadConfig{
		DeviceID: "chinamobile",
		Host:     "https://eos-beijing-1.cmecloud.cn",
		APIKey:   "AK_CM",
		Pass:     "SK_CM",
	})
	if err := cmMissingLoc.ValidateConfig(); err == nil {
		t.Fatalf("expected validation error when China Mobile Location Constraint is missing")
	}

	// 4. Amazon S3 works without Endpoint
	awsMgr := NewS3Manager(&config.UploadConfig{
		DeviceID: "aws",
		APIKey:   "AKIAIOSFODNN7EXAMPLE",
		Pass:     "secret",
		TwoFA:    "eu-west-1",
	})
	if err := awsMgr.ValidateConfig(); err != nil {
		t.Fatalf("AWS S3 without endpoint failed: %v", err)
	}
	if awsMgr.Endpoint != "https://s3.eu-west-1.amazonaws.com" {
		t.Fatalf("expected auto AWS endpoint, got %q", awsMgr.Endpoint)
	}

	// 5. Endpoint region inference (DigitalOcean Spaces & Wasabi)
	doMgr := NewS3Manager(&config.UploadConfig{
		DeviceID: "digitalocean",
		Host:     "nyc3.digitaloceanspaces.com",
		APIKey:   "DO_KEY",
		Pass:     "DO_SECRET",
	})
	if doMgr.Region != "nyc3" || doMgr.Endpoint != "https://nyc3.digitaloceanspaces.com" {
		t.Fatalf("unexpected DO inference: region=%q endpoint=%q", doMgr.Region, doMgr.Endpoint)
	}
}
