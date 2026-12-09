package netstorage

import (
	"testing"
	"time"
)

func TestNetStorageG2OSignature(t *testing.T) {
	acsAction := "version=1&action=dir&format=xml"
	authData, authSign := computeNetStorageG2OSignature("myaccount", "mysecretkey", "/12345/videos", acsAction, time.Unix(1700000000, 0).UTC(), "123456")
	if authData == "" || authSign == "" {
		t.Fatalf("expected non-empty NetStorage G2O headers, got data=%q sign=%q", authData, authSign)
	}
}
