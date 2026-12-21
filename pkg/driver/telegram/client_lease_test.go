package telegram

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"uploaderplus/internal/config"
)

func TestPooledClientLeasePreventsReap(t *testing.T) {
	const testKey = "test-lease-reap-key"
	staleTime := time.Now().Add(-telegramClientIdleTTL * 2)
	pc := &pooledClient{key: testKey, lastUsed: staleTime}
	release := pc.beginUse()
	pc.lastUsed = staleTime
	clientPoolMu.Lock()
	clientPool[testKey] = pc
	clientPoolMu.Unlock()
	t.Cleanup(func() { clientPoolMu.Lock(); delete(clientPool, testKey); clientPoolMu.Unlock() })

	reapIdleClients()
	clientPoolMu.Lock()
	_, stillPresent := clientPool[testKey]
	clientPoolMu.Unlock()
	if !stillPresent || pc.closed {
		t.Fatalf("expected active leased client to survive reapIdleClients")
	}
	release()
	pc.mu.Lock()
	pc.lastUsed = staleTime
	pc.mu.Unlock()
	reapIdleClients()
	clientPoolMu.Lock()
	_, afterRelease := clientPool[testKey]
	clientPoolMu.Unlock()
	if afterRelease || !pc.closed {
		t.Fatalf("expected released idle client to be reaped and closed")
	}
}

func TestHandleTelegramTransferError_DistinguishesUserCancel(t *testing.T) {
	cfg := config.UploadConfig{}
	internalErr := fmt.Errorf("mtproto disconnected: %w", context.Canceled)
	got := handleTelegramTransferError(context.Background(), cfg, "upload", internalErr)
	if got == nil || errors.Is(got, context.Canceled) {
		t.Fatalf("expected non-context.Canceled error for internal disconnect, got %v", got)
	}
	if strings.Contains(strings.ToLower(got.Error()), "context canceled") {
		t.Fatalf("unexpected 'context canceled' substring in error: %q", got.Error())
	}

	canceledCtx, cancel := context.WithCancel(context.Background())
	cancel()
	if userErr := handleTelegramTransferError(canceledCtx, cfg, "upload", context.Canceled); !errors.Is(userErr, context.Canceled) {
		t.Fatalf("expected context.Canceled for canceled ctx, got %v", userErr)
	}
}
