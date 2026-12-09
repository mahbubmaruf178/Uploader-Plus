package ftp

import (
	"context"
	"testing"
	"uploaderplus/internal/config"
)

func TestFTPManager_ParseConnectionURL(t *testing.T) {
	tests := []struct {
		name         string
		cfg          config.UploadConfig
		expectedHost string
		expectedPort int
		expectedUser string
		expectedPass string
		expectedPath string
		expectedTLS  bool
	}{
		{
			name: "Session link parsing",
			cfg: config.UploadConfig{
				Title:  "Lulustream FTP",
				APIKey: "ftp://mockuser:mockpass1234@ftp.lulustream.com/",
			},
			expectedHost: "ftp.lulustream.com",
			expectedPort: 21,
			expectedUser: "mockuser",
			expectedPass: "mockpass1234",
			expectedPath: "/",
			expectedTLS:  false,
		},
		{
			name: "Explicit host, port, credentials",
			cfg: config.UploadConfig{
				Title:        "Custom FTP",
				Host:         "ftp.example.com",
				Port:         2121,
				Username:     "testuser",
				Pass:         "testpass123",
				RootFolderID: "/uploads",
				Secure:       true,
			},
			expectedHost: "ftp.example.com",
			expectedPort: 2121,
			expectedUser: "testuser",
			expectedPass: "testpass123",
			expectedPath: "/uploads",
			expectedTLS:  true,
		},
		{
			name: "FTPS URL with custom port and subdirectory",
			cfg: config.UploadConfig{
				Title:  "FTPS Server",
				APIKey: "ftps://admin:secret@ftp.securehost.com:990/remote/dir",
			},
			expectedHost: "ftp.securehost.com",
			expectedPort: 990,
			expectedUser: "admin",
			expectedPass: "secret",
			expectedPath: "/remote/dir",
			expectedTLS:  true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mgr := NewFTPManagerFromConfig(tc.cfg)
			if mgr.Host != tc.expectedHost {
				t.Errorf("expected host %q, got %q", tc.expectedHost, mgr.Host)
			}
			if mgr.Port != tc.expectedPort {
				t.Errorf("expected port %d, got %d", tc.expectedPort, mgr.Port)
			}
			if mgr.Username != tc.expectedUser {
				t.Errorf("expected username %q, got %q", tc.expectedUser, mgr.Username)
			}
			if mgr.Password != tc.expectedPass {
				t.Errorf("expected password %q, got %q", tc.expectedPass, mgr.Password)
			}
			if mgr.RootFolderID != tc.expectedPath {
				t.Errorf("expected path %q, got %q", tc.expectedPath, mgr.RootFolderID)
			}
			if mgr.Secure != tc.expectedTLS {
				t.Errorf("expected secure %v, got %v", tc.expectedTLS, mgr.Secure)
			}
		})
	}
}

func TestFTPManager_CleanRemotePath(t *testing.T) {
	mgr := &FTPManager{RootFolderID: "/root"}

	cases := []struct {
		input    string
		expected string
	}{
		{"", "/root"},
		{"0", "/root"},
		{"root", "/root"},
		{"/videos", "/videos"},
		{"videos", "/videos"},
		{"/a/b/../c", "/a/c"},
	}

	for _, c := range cases {
		got := mgr.cleanRemotePath(c.input)
		if got != c.expected {
			t.Errorf("cleanRemotePath(%q) = %q; expected %q", c.input, got, c.expected)
		}
	}
}

func TestFTPManager_ImplementsHostFileManager(t *testing.T) {
	mgr := NewFTPManagerFromConfig(config.UploadConfig{
		Host:     "127.0.0.1",
		Port:     21,
		Username: "user",
		Pass:     "pass",
	})

	var _ config.HostFileManager = mgr
	_ = mgr
}

func TestFTPManager_ConnectTimeoutFailsGracefully(t *testing.T) {
	// Connect to non-existent local port to ensure timeout/error returns cleanly
	ctx, cancel := context.WithCancel(context.Background())
	cancel() // Cancel immediately

	mgr := NewFTPManagerFromConfig(config.UploadConfig{
		Host:     "127.0.0.1",
		Port:     65534,
		Username: "user",
		Pass:     "pass",
	})

	_, err := mgr.connect(ctx)
	if err == nil {
		t.Errorf("expected error connecting with canceled context, got nil")
	}
}
