package telegram

import (
	"context"
	"fmt"
	"strconv"
	"strings"

	"github.com/gotd/td/tg"

	"uploaderplus/pkg/logger"
)

const (
	telegramDialogsPageLimit = 100
	telegramMaxDialogPages   = 20
)

type dialogState struct {
	chats    []TelegramChat
	peers    map[string]tg.InputPeerClass
	seen     map[string]bool
	fullPeer map[string]bool
}

func newDialogState() *dialogState {
	return &dialogState{
		chats: []TelegramChat{{
			ID:      "me",
			Title:   "Saved Messages (Private Cloud)",
			Type:    "saved",
			CanPost: true,
		}},
		peers:    map[string]tg.InputPeerClass{"me": &tg.InputPeerSelf{}},
		seen:     map[string]bool{"me": true},
		fullPeer: map[string]bool{"me": true},
	}
}

func normalizePeerLookupKeys(selector string) []string {
	low := strings.ToLower(strings.TrimSpace(selector))
	if low == "" {
		return nil
	}
	keys := []string{low}
	stripped := strings.TrimPrefix(low, "-100")
	stripped = strings.TrimPrefix(stripped, "-")
	if stripped != "" && stripped != low {
		keys = append(keys, stripped)
	}
	return keys
}

func hasTargetPeer(peers map[string]tg.InputPeerClass, targetKey string) bool {
	for _, k := range normalizePeerLookupKeys(targetKey) {
		if _, ok := peers[k]; ok {
			return true
		}
	}
	return false
}

func setPeerKey(st *dialogState, key string, peer tg.InputPeerClass, isMin bool) {
	if key == "" || peer == nil {
		return
	}
	if isMin && st.fullPeer[key] {
		return
	}
	st.peers[key] = peer
	if !isMin {
		st.fullPeer[key] = true
	}
}

func appendChannelDialog(st *dialogState, c *tg.Channel) {
	if c == nil || c.Left {
		return
	}
	fullID := fmt.Sprintf("-100%d", c.ID)
	rawID := strconv.FormatInt(c.ID, 10)
	negID := fmt.Sprintf("-%d", c.ID)
	peer := &tg.InputPeerChannel{ChannelID: c.ID, AccessHash: c.AccessHash}
	setPeerKey(st, strings.ToLower(fullID), peer, c.Min)
	setPeerKey(st, rawID, peer, c.Min)
	setPeerKey(st, negID, peer, c.Min)
	if c.Username != "" {
		setPeerKey(st, "@"+strings.ToLower(c.Username), peer, c.Min)
	}
	if st.seen[fullID] {
		return
	}
	st.seen[fullID] = true
	chatType := "channel"
	if c.Megagroup {
		chatType = "group"
	}
	canPost := c.Creator || c.Megagroup || c.AdminRights.PostMessages
	st.chats = append(st.chats, TelegramChat{
		ID: fullID, Title: c.Title, Username: c.Username, Type: chatType, CanPost: canPost,
	})
}

func appendChatDialog(st *dialogState, c *tg.Chat) {
	if c == nil || c.Deactivated || c.Left {
		return
	}
	fullID := fmt.Sprintf("-%d", c.ID)
	rawID := strconv.FormatInt(c.ID, 10)
	peer := &tg.InputPeerChat{ChatID: c.ID}
	setPeerKey(st, fullID, peer, false)
	setPeerKey(st, rawID, peer, false)
	if st.seen[fullID] {
		return
	}
	st.seen[fullID] = true
	st.chats = append(st.chats, TelegramChat{ID: fullID, Title: c.Title, Type: "group", CanPost: true})
}

func appendUserDialog(st *dialogState, u *tg.User) {
	if u == nil || u.Deleted || u.Self {
		return
	}
	rawID := strconv.FormatInt(u.ID, 10)
	peer := &tg.InputPeerUser{UserID: u.ID, AccessHash: u.AccessHash}
	setPeerKey(st, rawID, peer, u.Min)
	if u.Username != "" {
		setPeerKey(st, "@"+strings.ToLower(u.Username), peer, u.Min)
	}
}

func ingestDialogBatch(st *dialogState, rawChats []tg.ChatClass, rawUsers []tg.UserClass) {
	for _, ch := range rawChats {
		switch c := ch.(type) {
		case *tg.Channel:
			appendChannelDialog(st, c)
		case *tg.Chat:
			appendChatDialog(st, c)
		}
	}
	for _, u := range rawUsers {
		if usr, ok := u.(*tg.User); ok {
			appendUserDialog(st, usr)
		}
	}
}

func extractDialogsPage(res tg.MessagesDialogsClass) ([]tg.DialogClass, []tg.MessageClass, []tg.ChatClass, []tg.UserClass, bool) {
	switch d := res.(type) {
	case *tg.MessagesDialogs:
		return d.Dialogs, d.Messages, d.Chats, d.Users, false
	case *tg.MessagesDialogsSlice:
		return d.Dialogs, d.Messages, d.Chats, d.Users, true
	default:
		return nil, nil, nil, nil, false
	}
}

func peerIDKey(p tg.PeerClass) string {
	switch v := p.(type) {
	case *tg.PeerChannel:
		return fmt.Sprintf("-100%d", v.ChannelID)
	case *tg.PeerChat:
		return fmt.Sprintf("-%d", v.ChatID)
	case *tg.PeerUser:
		return strconv.FormatInt(v.UserID, 10)
	default:
		return ""
	}
}

func findDialogMessageDate(msgs []tg.MessageClass, peerKey string, topMsgID int) int {
	for _, raw := range msgs {
		switch m := raw.(type) {
		case *tg.Message:
			if m != nil && m.ID == topMsgID && peerIDKey(m.PeerID) == peerKey {
				return m.Date
			}
		case *tg.MessageService:
			if m != nil && m.ID == topMsgID && peerIDKey(m.PeerID) == peerKey {
				return m.Date
			}
		}
	}
	return 0
}

func nextDialogCursor(dialogs []tg.DialogClass, msgs []tg.MessageClass, peers map[string]tg.InputPeerClass) (int, int, tg.InputPeerClass, bool) {
	for i := len(dialogs) - 1; i >= 0; i-- {
		d, ok := dialogs[i].(*tg.Dialog)
		if !ok || d == nil {
			continue
		}
		key := peerIDKey(d.Peer)
		peer, ok := peers[key]
		if !ok || peer == nil {
			continue
		}
		return findDialogMessageDate(msgs, key, d.TopMessage), d.TopMessage, peer, true
	}
	return 0, 0, nil, false
}

func scanDialogFolder(ctx context.Context, api *tg.Client, st *dialogState, folderID int, stopWhenKey string) error {
	offsetDate, offsetID := 0, 0
	var offsetPeer tg.InputPeerClass = &tg.InputPeerEmpty{}
	for page := 0; page < telegramMaxDialogPages; page++ {
		req := &tg.MessagesGetDialogsRequest{
			OffsetDate: offsetDate, OffsetID: offsetID, OffsetPeer: offsetPeer, Limit: telegramDialogsPageLimit,
		}
		req.SetFolderID(folderID)
		res, err := api.MessagesGetDialogs(ctx, req)
		if err != nil {
			return err
		}
		dialogs, msgs, chats, users, isSlice := extractDialogsPage(res)
		ingestDialogBatch(st, chats, users)
		if stopWhenKey != "" && hasTargetPeer(st.peers, stopWhenKey) {
			return nil
		}
		if !isSlice || len(dialogs) == 0 {
			break
		}
		nd, nid, np, ok := nextDialogCursor(dialogs, msgs, st.peers)
		if !ok || (nd == offsetDate && nid == offsetID) {
			break
		}
		offsetDate, offsetID, offsetPeer = nd, nid, np
	}
	return nil
}

func fetchDialogsAndPeers(ctx context.Context, api *tg.Client, stopWhenKey string) ([]TelegramChat, map[string]tg.InputPeerClass, error) {
	st := newDialogState()
	if err := scanDialogFolder(ctx, api, st, 0, stopWhenKey); err != nil {
		return nil, nil, err
	}
	if stopWhenKey != "" && hasTargetPeer(st.peers, stopWhenKey) {
		return st.chats, st.peers, nil
	}
	if err := scanDialogFolder(ctx, api, st, 1, stopWhenKey); err != nil {
		logger.Warnf("[Telegram] fetchDialogsAndPeers: archived folder scan failed: %v", err)
	}
	return st.chats, st.peers, nil
}

func tryResolveBasicChatByID(ctx context.Context, api *tg.Client, selector string) tg.InputPeerClass {
	if !strings.HasPrefix(selector, "-") || strings.HasPrefix(selector, "-100") {
		return nil
	}
	id, err := strconv.ParseInt(strings.TrimPrefix(selector, "-"), 10, 64)
	if err != nil || id <= 0 {
		return nil
	}
	res, err := api.MessagesGetChats(ctx, []int64{id})
	if err != nil || res == nil {
		return nil
	}
	for _, raw := range res.GetChats() {
		if c, ok := raw.(*tg.Chat); ok && c != nil && c.ID == id && !c.Deactivated && !c.Left {
			return &tg.InputPeerChat{ChatID: c.ID}
		}
	}
	return nil
}
