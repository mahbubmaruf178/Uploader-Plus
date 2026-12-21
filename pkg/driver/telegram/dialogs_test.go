package telegram

import (
	"testing"

	"github.com/gotd/td/tg"
)

func TestNormalizePeerLookupKeysAndHasTargetPeer(t *testing.T) {
	keys := normalizePeerLookupKeys("-1002599396157")
	if len(keys) != 2 || keys[0] != "-1002599396157" || keys[1] != "2599396157" {
		t.Fatalf("unexpected keys for channel: %v", keys)
	}
	peers := map[string]tg.InputPeerClass{
		"-1002599396157": &tg.InputPeerChannel{ChannelID: 2599396157, AccessHash: 99},
		"2599396157":     &tg.InputPeerChannel{ChannelID: 2599396157, AccessHash: 99},
	}
	if !hasTargetPeer(peers, "-1002599396157") || !hasTargetPeer(peers, "2599396157") {
		t.Fatalf("expected channel lookup to succeed")
	}
	if hasTargetPeer(peers, "-12345") {
		t.Fatalf("did not expect unknown chat to match")
	}
}

func TestIngestDialogBatch_PreservesFullPeerAndSkipsLeft(t *testing.T) {
	st := newDialogState()
	chats := []tg.ChatClass{
		&tg.Channel{ID: 2599396157, AccessHash: 777, Title: "Storage", Megagroup: true},
		&tg.Channel{ID: 2599396157, AccessHash: 1, Title: "Storage", Min: true},
		&tg.Channel{ID: 999999, AccessHash: 123, Title: "LeftGroup", Left: true},
	}
	ingestDialogBatch(st, chats, nil)
	for _, key := range []string{"-1002599396157", "2599396157", "-2599396157"} {
		ch, ok := st.peers[key].(*tg.InputPeerChannel)
		if !ok || ch.AccessHash != 777 {
			t.Fatalf("key %s got %#v, want AccessHash 777", key, st.peers[key])
		}
	}
	if hasTargetPeer(st.peers, "-100999999") {
		t.Fatalf("expected Left channel to be skipped")
	}
}

func TestNextDialogCursor_SkipsFolderAndHandlesServiceMessage(t *testing.T) {
	peer := &tg.InputPeerChannel{ChannelID: 2599396157, AccessHash: 55}
	peers := map[string]tg.InputPeerClass{"-1002599396157": peer}
	dialogs := []tg.DialogClass{
		&tg.Dialog{Peer: &tg.PeerChannel{ChannelID: 2599396157}, TopMessage: 42},
		&tg.DialogFolder{Folder: tg.Folder{ID: 1, Title: "Archive"}},
	}
	msgs := []tg.MessageClass{
		&tg.MessageService{ID: 42, Date: 1700001234, PeerID: &tg.PeerChannel{ChannelID: 2599396157}},
	}
	date, topID, gotPeer, ok := nextDialogCursor(dialogs, msgs, peers)
	if !ok || date != 1700001234 || topID != 42 || gotPeer != peer {
		t.Fatalf("unexpected cursor: ok=%v date=%d topID=%d peer=%#v", ok, date, topID, gotPeer)
	}
}
