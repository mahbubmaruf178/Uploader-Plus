package automotion

import (
	"testing"

	"uploaderplus/internal/config"
)

func TestBuildUploadAttemptChain_RotationAndFailover(t *testing.T) {
	hostsCfg := &config.HostsConfig{
		GoogleDrive: config.ServiceConfig{
			Upload: []config.UploadConfig{
				{Title: "gdrive-primary"},
				{Title: "gdrive-backup-1"},
				{Title: "gdrive-backup-2"},
			},
		},
		CloudflareR2: config.ServiceConfig{
			Upload: []config.UploadConfig{
				{Title: "r2-archive"},
			},
		},
	}

	task := &AutoUploadTask{
		Host:                 "google_drive",
		AccountTitle:         "gdrive-primary",
		FolderID:             "fld_main",
		RotateAccounts:       true,
		FallbackHost:         "cloudflare_r2",
		FallbackAccountTitle: "r2-archive",
		FallbackFolderID:     "bucket/fallback",
	}

	chain := buildUploadAttemptChain(task, hostsCfg)
	if len(chain) != 4 {
		t.Fatalf("expected 4 candidates (primary + 2 rotated + 1 fallback), got %d: %+v", len(chain), chain)
	}
	if chain[0].AccountTitle != "gdrive-primary" || chain[0].Reason != "primary" {
		t.Fatalf("unexpected candidate 0: %+v", chain[0])
	}
	if chain[1].AccountTitle != "gdrive-backup-1" || chain[1].Reason != "account_rotation" {
		t.Fatalf("unexpected candidate 1: %+v", chain[1])
	}
	if chain[2].AccountTitle != "gdrive-backup-2" || chain[2].Reason != "account_rotation" {
		t.Fatalf("unexpected candidate 2: %+v", chain[2])
	}
	if chain[3].Host != "cloudflare_r2" || chain[3].AccountTitle != "r2-archive" || chain[3].FolderID != "bucket/fallback" || chain[3].Reason != "host_failover" {
		t.Fatalf("unexpected candidate 3: %+v", chain[3])
	}

	// Without rotation or fallback -> single primary attempt
	simpleTask := &AutoUploadTask{Host: "google_drive", AccountTitle: "gdrive-primary"}
	simpleChain := buildUploadAttemptChain(simpleTask, hostsCfg)
	if len(simpleChain) != 1 {
		t.Fatalf("expected 1 candidate when rotation/failover disabled, got %d", len(simpleChain))
	}
}
