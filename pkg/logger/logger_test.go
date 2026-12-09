package logger

import "testing"

func TestFormatRelativePath(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{`C:/workspace/uploader-plus/api/auth.go`, "api/auth.go"},
		{`C:\workspace\uploader-plus\internal\cli\root.go`, "internal/cli/root.go"},
		{`uploaderplus/pkg/driver/streamtape/streamtape.go`, "pkg/driver/streamtape/streamtape.go"},
		{`/home/runner/work/uploader-plus/uploader-plus/main.go`, "main.go"},
		{`/usr/local/go/src/net/http/server.go`, "http/server.go"},
	}

	for _, tc := range cases {
		if got := formatRelativePath(tc.in); got != tc.want {
			t.Errorf("formatRelativePath(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}
