package telegram

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gotd/td/session"
	gotdtelegram "github.com/gotd/td/telegram"
	"github.com/gotd/td/tg"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"
)

const (
	telegramSessionsDir    = "data/telegram_sessions"
	telegramClientIdleTTL  = 5 * time.Minute
	telegramPeerCacheTTL   = 5 * time.Minute
	telegramConnectTimeout = 25 * time.Second
)

// TelegramUserInfo summarizes the authenticated Telegram user account.
type TelegramUserInfo struct {
	ID               int64  `json:"id"`
	Username         string `json:"username,omitempty"`
	FirstName        string `json:"first_name,omitempty"`
	LastName         string `json:"last_name,omitempty"`
	Phone            string `json:"phone,omitempty"`
	IsPremium        bool   `json:"is_premium"`
	MaxFileSizeBytes int64  `json:"max_file_size_bytes"`
}

// TelegramChat describes a selectable Telegram storage target (Saved Messages, channel, or group).
type TelegramChat struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Username string `json:"username,omitempty"`
	Type     string `json:"type"` // "saved" | "channel" | "group" | "user"
	CanPost  bool   `json:"can_post"`
}

// ParseCredentials extracts and validates Telegram MTProto API credentials from UploadConfig.
func ParseCredentials(cfg config.UploadConfig) (appID int, appHash string, phone string, targetChat string, err error) {
	rawID := strings.TrimSpace(cfg.ClientID)
	if rawID == "" {
		rawID = strings.TrimSpace(cfg.APIKey)
	}
	appHash = strings.TrimSpace(cfg.ClientSecret)
	if appHash == "" {
		appHash = strings.TrimSpace(cfg.Pass)
	}
	phone = NormalizePhone(cfg.Username)
	targetChat = strings.TrimSpace(cfg.RootFolderID)
	if targetChat == "" {
		targetChat = "me"
	}

	if rawID == "" {
		return 0, "", "", "", fmt.Errorf("Telegram API ID is required (get it from https://my.telegram.org)")
	}
	appID, err = strconv.Atoi(rawID)
	if err != nil || appID <= 0 {
		return 0, "", "", "", fmt.Errorf("Telegram API ID must be a positive integer (got %q)", rawID)
	}
	if appHash == "" {
		return 0, "", "", "", fmt.Errorf("Telegram API Hash is required (get it from https://my.telegram.org)")
	}
	return appID, appHash, phone, targetChat, nil
}

// NormalizePhone normalizes a phone number string to a canonical format (+digits).
func NormalizePhone(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	var b strings.Builder
	for i, r := range s {
		if r == '+' && i == 0 {
			b.WriteRune(r)
		} else if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// SessionKey computes a deterministic key for a Telegram account session.
// Keyed by (appID, phone) so editing the account title or switching target channels
// reuses the same authenticated MTProto session without re-verifying OTP.
func SessionKey(cfg config.UploadConfig) string {
	appID, _, phone, _, _ := ParseCredentials(cfg)
	identity := phone
	if identity == "" {
		identity = strings.ToLower(strings.TrimSpace(cfg.Title))
	}
	sum := sha256.Sum256([]byte(fmt.Sprintf("tg:%d:%s", appID, identity)))
	return hex.EncodeToString(sum[:12])
}

// SessionFilePath returns the persistent session file path for the given account config.
func SessionFilePath(cfg config.UploadConfig) string {
	return filepath.Join(telegramSessionsDir, SessionKey(cfg)+".session.json")
}

// ensureSessionDir ensures the local Telegram session directory exists with restrictive permissions.
func ensureSessionDir() error {
	return os.MkdirAll(telegramSessionsDir, 0o700)
}

// hydrateSessionFromCookie optionally restores a session file from cfg.Cookie if the local
// session file does not exist yet (helpful when importing a host configuration backup).
func hydrateSessionFromCookie(cfg config.UploadConfig, sessionPath string) {
	rawCookie := strings.TrimSpace(cfg.Cookie)
	if rawCookie == "" {
		return
	}
	if info, err := os.Stat(sessionPath); err == nil && info.Size() > 0 {
		return
	}
	if err := ensureSessionDir(); err != nil {
		return
	}
	var data []byte
	if strings.HasPrefix(rawCookie, "{") {
		data = []byte(rawCookie)
	} else if decoded, err := base64.StdEncoding.DecodeString(rawCookie); err == nil && len(decoded) > 0 {
		data = decoded
	}
	if len(data) > 0 {
		_ = os.WriteFile(sessionPath, data, 0o600)
	}
}

func newGotdOptions(sessionPath string) gotdtelegram.Options {
	return gotdtelegram.Options{
		SessionStorage: &session.FileStorage{Path: sessionPath},
		NoUpdates:      true,
		UploadPoolSize: 4,
		FilePoolSize:   2,
		Device: gotdtelegram.DeviceConfig{
			DeviceModel:   "UploaderPlus",
			SystemVersion: runtime.GOOS + "/" + runtime.GOARCH,
			AppVersion:    "1.0.0-beta",
		},
	}
}

type peerCacheEntry struct {
	peer      tg.InputPeerClass
	expiresAt time.Time
}

type pooledClient struct {
	key        string
	client     *gotdtelegram.Client
	mu         sync.Mutex
	lastUsed   time.Time
	closed     bool
	peerCache  map[string]peerCacheEntry
	selfUser   *tg.User
	selfLoaded time.Time
}

func (p *pooledClient) touch() {
	p.mu.Lock()
	p.lastUsed = time.Now()
	p.mu.Unlock()
}

func (p *pooledClient) close() {
	p.mu.Lock()
	if p.closed {
		p.mu.Unlock()
		return
	}
	p.closed = true
	cli := p.client
	p.mu.Unlock()

	if cli != nil {
		_ = cli.Close()
	}
}

func (p *pooledClient) isClosed() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.closed || p.client == nil {
		return true
	}
	select {
	case <-p.client.Done():
		p.closed = true
		return true
	default:
		return false
	}
}

var (
	clientPoolMu       sync.Mutex
	clientPool         = make(map[string]*pooledClient)
	reaperOnce         sync.Once
	reaperStopCh       = make(chan struct{})
	reaperStopOnce     sync.Once
)

func startClientReaper() {
	reaperOnce.Do(func() {
		go func() {
			ticker := time.NewTicker(60 * time.Second)
			defer ticker.Stop()
			for {
				select {
				case <-reaperStopCh:
					return
				case <-ticker.C:
					reapIdleClients()
					reapExpiredAuthSessions()
				}
			}
		}()
	})
}

func reapIdleClients() {
	now := time.Now()
	var toClose []*pooledClient

	clientPoolMu.Lock()
	for k, pc := range clientPool {
		pc.mu.Lock()
		idle := now.Sub(pc.lastUsed) > telegramClientIdleTTL || pc.closed
		pc.mu.Unlock()
		if idle {
			toClose = append(toClose, pc)
			delete(clientPool, k)
		}
	}
	clientPoolMu.Unlock()

	for _, pc := range toClose {
		pc.close()
	}
}

// InvalidateClient closes and evicts any pooled MTProto client for the given account config.
func InvalidateClient(cfg config.UploadConfig) {
	key := SessionKey(cfg)
	clientPoolMu.Lock()
	pc, ok := clientPool[key]
	if ok {
		delete(clientPool, key)
	}
	clientPoolMu.Unlock()
	if ok && pc != nil {
		pc.close()
	}
}

// InvalidateAllClients closes all pooled MTProto clients (used when accounts are edited or deleted).
func InvalidateAllClients() {
	var toClose []*pooledClient
	clientPoolMu.Lock()
	for k, pc := range clientPool {
		toClose = append(toClose, pc)
		delete(clientPool, k)
	}
	clientPoolMu.Unlock()
	for _, pc := range toClose {
		pc.close()
	}
}

// CloseAllClients closes all pooled MTProto clients and any pending interactive auth sessions.
// Intended to be invoked during graceful application shutdown.
func CloseAllClients() {
	reaperStopOnce.Do(func() {
		close(reaperStopCh)
	})
	InvalidateAllClients()
	CloseAllAuthSessions()
}

func acquireClient(ctx context.Context, cfg config.UploadConfig) (*pooledClient, error) {
	startClientReaper()

	appID, appHash, _, _, err := ParseCredentials(cfg)
	if err != nil {
		return nil, err
	}

	key := SessionKey(cfg)
	sessionPath := SessionFilePath(cfg)
	hydrateSessionFromCookie(cfg, sessionPath)

	clientPoolMu.Lock()
	if existing, ok := clientPool[key]; ok && !existing.isClosed() {
		existing.touch()
		clientPoolMu.Unlock()
		return existing, nil
	}
	clientPoolMu.Unlock()

	if info, err := os.Stat(sessionPath); err != nil || info.Size() == 0 {
		return nil, fmt.Errorf("Telegram account is not signed in yet. Open Host Manager → Edit Account and sign in with your phone verification code")
	}

	connectCtx, cancel := context.WithTimeout(ctx, telegramConnectTimeout)
	defer cancel()

	cli, err := gotdtelegram.Connect(connectCtx, appID, appHash, newGotdOptions(sessionPath))
	if err != nil {
		logger.Errorf("[Telegram] acquireClient: Connect failed: %v", err)
		return nil, fmt.Errorf("failed to connect to Telegram MTProto: %w", err)
	}

	statusCtx, statusCancel := context.WithTimeout(ctx, 15*time.Second)
	status, err := cli.Auth().Status(statusCtx)
	statusCancel()
	if err != nil {
		_ = cli.Close()
		return nil, fmt.Errorf("failed to check Telegram authorization status: %w", err)
	}
	if !status.Authorized {
		_ = cli.Close()
		return nil, fmt.Errorf("Telegram session expired or not signed in. Open Host Manager → Edit Account and sign in again")
	}

	pc := &pooledClient{
		key:       key,
		client:    cli,
		lastUsed:  time.Now(),
		peerCache: make(map[string]peerCacheEntry),
	}

	clientPoolMu.Lock()
	if prev, ok := clientPool[key]; ok && !prev.isClosed() {
		prev.touch()
		clientPoolMu.Unlock()
		_ = cli.Close()
		return prev, nil
	}
	clientPool[key] = pc
	clientPoolMu.Unlock()

	return pc, nil
}

func userToInfo(u *tg.User) *TelegramUserInfo {
	if u == nil {
		return nil
	}
	var maxFile int64 = 2 * 1024 * 1024 * 1024 // 2 GiB standard limit
	if u.Premium {
		maxFile = 4 * 1024 * 1024 * 1024 // 4 GiB Telegram Premium limit
	}
	return &TelegramUserInfo{
		ID:               u.ID,
		Username:         u.Username,
		FirstName:        u.FirstName,
		LastName:         u.LastName,
		Phone:            u.Phone,
		IsPremium:        u.Premium,
		MaxFileSizeBytes: maxFile,
	}
}

func randomInt64() int64 {
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		return time.Now().UnixNano()
	}
	v := int64(binary.LittleEndian.Uint64(b[:]))
	if v == 0 {
		return time.Now().UnixNano()
	}
	return v
}

// ParsePeerSelector normalizes a target chat/channel selector string.
func ParsePeerSelector(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" || strings.EqualFold(s, "me") || strings.EqualFold(s, "saved") || strings.EqualFold(s, "saved_messages") {
		return "me"
	}
	return s
}

func resolveTargetPeer(ctx context.Context, pc *pooledClient, targetChat string) (tg.InputPeerClass, error) {
	selector := ParsePeerSelector(targetChat)
	if selector == "me" {
		return &tg.InputPeerSelf{}, nil
	}

	cacheKey := strings.ToLower(selector)
	pc.mu.Lock()
	if entry, ok := pc.peerCache[cacheKey]; ok && time.Now().Before(entry.expiresAt) && entry.peer != nil {
		pc.mu.Unlock()
		return entry.peer, nil
	}
	pc.mu.Unlock()

	api := pc.client.API()

	// Handle @username or t.me/username links
	if strings.HasPrefix(selector, "@") || strings.Contains(strings.ToLower(selector), "t.me/") {
		uname := selector
		if idx := strings.Index(strings.ToLower(uname), "t.me/"); idx >= 0 {
			uname = uname[idx+len("t.me/"):]
		}
		uname = strings.TrimPrefix(strings.Trim(uname, "/ "), "@")
		if uname == "" {
			return &tg.InputPeerSelf{}, nil
		}
		resolved, err := api.ContactsResolveUsername(ctx, &tg.ContactsResolveUsernameRequest{Username: uname})
		if err != nil {
			return nil, fmt.Errorf("failed to resolve Telegram username %q: %w", selector, err)
		}
		peer, err := peerFromResolved(resolved)
		if err != nil {
			return nil, err
		}
		pc.cachePeer(cacheKey, peer)
		return peer, nil
	}

	// Numeric chat/channel ID: populate from user's dialogs
	chats, peersByID, err := fetchDialogsAndPeers(ctx, api)
	if err != nil {
		return nil, fmt.Errorf("failed to load Telegram chats to resolve %q: %w", selector, err)
	}
	_ = chats

	now := time.Now().Add(telegramPeerCacheTTL)
	pc.mu.Lock()
	for k, peer := range peersByID {
		pc.peerCache[k] = peerCacheEntry{peer: peer, expiresAt: now}
	}
	if entry, ok := pc.peerCache[cacheKey]; ok {
		pc.mu.Unlock()
		return entry.peer, nil
	}
	// Also try normalized channel ID without -100 prefix
	trimmed := strings.TrimPrefix(cacheKey, "-100")
	trimmed = strings.TrimPrefix(trimmed, "-")
	if entry, ok := pc.peerCache[trimmed]; ok {
		pc.mu.Unlock()
		return entry.peer, nil
	}
	pc.mu.Unlock()

	return nil, fmt.Errorf("Telegram chat/channel %q not found in your account dialogs. Click 'Load Chats' in Host Manager to pick a valid chat or use 'me' for Saved Messages", selector)
}

func (p *pooledClient) cachePeer(key string, peer tg.InputPeerClass) {
	p.mu.Lock()
	p.peerCache[key] = peerCacheEntry{peer: peer, expiresAt: time.Now().Add(telegramPeerCacheTTL)}
	p.mu.Unlock()
}

func peerFromResolved(resolved *tg.ContactsResolvedPeer) (tg.InputPeerClass, error) {
	if resolved == nil || resolved.Peer == nil {
		return nil, fmt.Errorf("empty resolved Telegram peer")
	}
	switch p := resolved.Peer.(type) {
	case *tg.PeerChannel:
		for _, ch := range resolved.Chats {
			if c, ok := ch.(*tg.Channel); ok && c.ID == p.ChannelID {
				return &tg.InputPeerChannel{ChannelID: c.ID, AccessHash: c.AccessHash}, nil
			}
		}
	case *tg.PeerChat:
		return &tg.InputPeerChat{ChatID: p.ChatID}, nil
	case *tg.PeerUser:
		for _, u := range resolved.Users {
			if usr, ok := u.(*tg.User); ok && usr.ID == p.UserID {
				return &tg.InputPeerUser{UserID: usr.ID, AccessHash: usr.AccessHash}, nil
			}
		}
	}
	return nil, fmt.Errorf("could not construct InputPeer from resolved Telegram peer")
}

func fetchDialogsAndPeers(ctx context.Context, api *tg.Client) ([]TelegramChat, map[string]tg.InputPeerClass, error) {
	chatsOut := []TelegramChat{
		{
			ID:      "me",
			Title:   "Saved Messages (Private Cloud)",
			Type:    "saved",
			CanPost: true,
		},
	}
	peers := map[string]tg.InputPeerClass{
		"me": &tg.InputPeerSelf{},
	}

	res, err := api.MessagesGetDialogs(ctx, &tg.MessagesGetDialogsRequest{
		OffsetPeer: &tg.InputPeerEmpty{},
		Limit:      100,
	})
	if err != nil {
		return nil, nil, err
	}

	var rawChats []tg.ChatClass
	var rawUsers []tg.UserClass
	switch d := res.(type) {
	case *tg.MessagesDialogs:
		rawChats = d.Chats
		rawUsers = d.Users
	case *tg.MessagesDialogsSlice:
		rawChats = d.Chats
		rawUsers = d.Users
	}

	seen := map[string]bool{"me": true}
	for _, ch := range rawChats {
		switch c := ch.(type) {
		case *tg.Channel:
			if c.Left {
				continue
			}
			fullID := fmt.Sprintf("-100%d", c.ID)
			rawID := strconv.FormatInt(c.ID, 10)
			peer := &tg.InputPeerChannel{ChannelID: c.ID, AccessHash: c.AccessHash}
			peers[strings.ToLower(fullID)] = peer
			peers[rawID] = peer
			if c.Username != "" {
				peers["@"+strings.ToLower(c.Username)] = peer
			}
			if seen[fullID] {
				continue
			}
			seen[fullID] = true

			chatType := "channel"
			if c.Megagroup {
				chatType = "group"
			}
			canPost := c.Creator || c.Megagroup || (c.AdminRights.PostMessages)
			chatsOut = append(chatsOut, TelegramChat{
				ID:       fullID,
				Title:    c.Title,
				Username: c.Username,
				Type:     chatType,
				CanPost:  canPost,
			})

		case *tg.Chat:
			if c.Deactivated || c.Left {
				continue
			}
			fullID := fmt.Sprintf("-%d", c.ID)
			rawID := strconv.FormatInt(c.ID, 10)
			peer := &tg.InputPeerChat{ChatID: c.ID}
			peers[fullID] = peer
			peers[rawID] = peer
			if seen[fullID] {
				continue
			}
			seen[fullID] = true

			chatsOut = append(chatsOut, TelegramChat{
				ID:      fullID,
				Title:   c.Title,
				Type:    "group",
				CanPost: true,
			})
		}
	}

	for _, u := range rawUsers {
		usr, ok := u.(*tg.User)
		if !ok || usr.Deleted || usr.Self {
			continue
		}
		rawID := strconv.FormatInt(usr.ID, 10)
		peer := &tg.InputPeerUser{UserID: usr.ID, AccessHash: usr.AccessHash}
		peers[rawID] = peer
		if usr.Username != "" {
			peers["@"+strings.ToLower(usr.Username)] = peer
		}
	}

	return chatsOut, peers, nil
}

// ListChats returns the user's Saved Messages, channels, and groups for storage target selection.
func ListChats(ctx context.Context, cfg config.UploadConfig) ([]TelegramChat, error) {
	pc, err := acquireClient(ctx, cfg)
	if err != nil {
		return nil, err
	}
	pc.touch()

	chats, peers, err := fetchDialogsAndPeers(ctx, pc.client.API())
	if err != nil {
		return nil, err
	}
	now := time.Now().Add(telegramPeerCacheTTL)
	pc.mu.Lock()
	for k, peer := range peers {
		pc.peerCache[k] = peerCacheEntry{peer: peer, expiresAt: now}
	}
	pc.mu.Unlock()

	return chats, nil
}
