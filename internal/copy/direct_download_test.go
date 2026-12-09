package copy

import (
	"context"
	"errors"
	"testing"
)

func TestResolveAuthenticatedDownloadSpec_RejectsBlockedHosts(t *testing.T) {
	for _, host := range []string{"doodstream", "voe", "lulustream", "mixdrop", "terabox", "protondrive"} {
		_, err := ResolveAuthenticatedDownloadSpec(context.Background(), CopyFileRequest{
			SrcHostname: host,
			FileID:      "abc123",
			FileName:    "video.mp4",
		})
		if err == nil || !errors.Is(err, ErrHostDownloadNotSupported) {
			t.Fatalf("expected ErrHostDownloadNotSupported for %s, got %v", host, err)
		}
	}
}
