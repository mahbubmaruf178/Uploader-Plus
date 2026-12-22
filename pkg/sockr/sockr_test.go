package sockr

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func TestRouterDispatch(t *testing.T) {
	router := NewRouter()
	handled := false

	router.On("test/event", func(c *Ctx) {
		handled = true
	})

	ctx := &Ctx{Payload: &Message{Event: "test/event"}}
	router.Dispatch(ctx, "test/event")

	if !handled {
		t.Errorf("Expected route handler to be dispatched")
	}
}

func TestNormalizePath(t *testing.T) {
	tests := []struct {
		input    string
		expected string
	}{
		{"", "/"},
		{"test", "/test"},
		{"/test/", "/test"},
		{"torrent/add", "/torrent/add"},
	}

	for _, tt := range tests {
		result := normalizePath(tt.input)
		if result != tt.expected {
			t.Errorf("normalizePath(%q) = %q, expected %q", tt.input, result, tt.expected)
		}
	}
}

func TestHubWebSocketRoundTrip(t *testing.T) {
	router := NewRouter()
	router.On("ping", func(c *Ctx) {
		c.Write(Msg{"pong": true, "echo": c.Payload.StringVal("msg")})
	})
	hub := NewHub(router)
	srv := httptest.NewServer(hub)
	defer srv.Close()
	defer hub.CloseAll()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http")
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	conn, _, err := websocket.Dial(ctx, wsURL, nil)
	if err != nil {
		t.Fatalf("websocket dial failed: %v", err)
	}
	defer conn.CloseNow()

	// Read welcome frame
	_, welcomeBytes, err := conn.Read(ctx)
	if err != nil {
		t.Fatalf("read welcome failed: %v", err)
	}
	var welcome Message
	if err := json.Unmarshal(welcomeBytes, &welcome); err != nil || welcome.Event != "welcome" {
		t.Fatalf("expected welcome frame, got %s (err=%v)", string(welcomeBytes), err)
	}

	// Send ping request with req_id
	reqBytes, _ := json.Marshal(Message{
		Event: "ping",
		ReqID: "req_1",
		Data:  map[string]any{"msg": "hello"},
	})
	if err := conn.Write(ctx, websocket.MessageText, reqBytes); err != nil {
		t.Fatalf("write ping failed: %v", err)
	}

	_, respBytes, err := conn.Read(ctx)
	if err != nil {
		t.Fatalf("read pong failed: %v", err)
	}
	var resp Message
	if err := json.Unmarshal(respBytes, &resp); err != nil {
		t.Fatalf("unmarshal pong failed: %v", err)
	}
	if resp.Event != "ping" || resp.ReqID != "req_1" || resp.Data["pong"] != true || resp.Data["echo"] != "hello" {
		t.Fatalf("unexpected pong response: %+v", resp)
	}
}

func TestIsExpectedCloseErr(t *testing.T) {
	expected := []error{
		net.ErrClosed,
		io.EOF,
		context.Canceled,
		errors.New("failed to handle control frame opClose: use of closed network connection"),
		websocket.CloseError{Code: websocket.StatusGoingAway},
		websocket.CloseError{Code: websocket.StatusNoStatusRcvd},
	}
	for _, err := range expected {
		if !isExpectedCloseErr(err) {
			t.Errorf("expected %v to be treated as normal close", err)
		}
	}
	if isExpectedCloseErr(errors.New("corrupt frame header")) {
		t.Errorf("unexpected error should not be suppressed")
	}
}
