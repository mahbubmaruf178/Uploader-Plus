package sockr

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"runtime/debug"
	"strconv"
	"strings"
	"sync"
	"time"

	"uploaderplus/pkg/logger"

	"github.com/coder/websocket"
)

// Msg defines a generic JSON map payload for socket message bodies.
type Msg map[string]any

// Message defines the wire format for event payloads exchanged over WebSockets.
type Message struct {
	Event  string         `json:"event"`
	Data   map[string]any `json:"data"`
	Status int            `json:"status"`
	ReqID  string         `json:"req_id,omitempty"`
}

// StringVal retrieves a string representation for a payload key.
func (m *Message) StringVal(key string) string {
	if m == nil || m.Data == nil {
		return ""
	}
	return fmt.Sprintf("%v", m.Data[key])
}

// IntVal extracts an integer value for a payload key.
func (m *Message) IntVal(key string) int {
	if m == nil || m.Data == nil {
		return 0
	}
	if val, ok := m.Data[key].(int); ok {
		return val
	}
	if val, ok := m.Data[key].(float64); ok {
		return int(val)
	}
	return 0
}

// Ctx tracks an active WebSocket client session lifecycle and state.
type Ctx struct {
	hub           *Hub
	conn          *websocket.Conn
	connCtx       context.Context
	connCancel    context.CancelFunc
	Send          chan Message
	sendPrepared  chan []byte
	IsClientClose chan struct{}
	dispatchSem   chan struct{}
	Payload       *Message
	UserID        string
	sessionToken  string
	closed        bool
	mu            sync.Mutex
	root          *Ctx // non-nil on per-request cloned contexts; delegates connection state to root
}

func (c *Ctx) rootCtx() *Ctx {
	if c != nil && c.root != nil {
		return c.root
	}
	return c
}

func (c *Ctx) cloneForRequest(msg *Message) *Ctx {
	base := c.rootCtx()
	return &Ctx{
		hub:           base.hub,
		conn:          base.conn,
		Send:          base.Send,
		sendPrepared:  base.sendPrepared,
		IsClientClose: base.IsClientClose,
		Payload:       msg,
		UserID:        base.UserID,
		root:          base,
	}
}

// IsAllowedOrigin strictly validates that WebSocket connections originate only from localhost.
func IsAllowedOrigin(origin string) bool {
	if origin == "" {
		return true // Allow non-browser clients and same-origin local tools
	}
	u, err := url.Parse(origin)
	if err != nil {
		logger.Errorf("[SockR] IsAllowedOrigin: url.Parse failed: %v", err)
		return false
	}
	host := u.Hostname()
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

// isAllowedOriginForRequest permits same-origin requests (supporting reverse proxies/LAN domains)
// as well as localhost origins.
func isAllowedOriginForRequest(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil {
		return false
	}
	if r.Host != "" && strings.EqualFold(u.Host, r.Host) {
		return true
	}
	host := u.Hostname()
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

func isExpectedCloseErr(err error) bool {
	if err == nil {
		return false
	}
	switch websocket.CloseStatus(err) {
	case websocket.StatusNormalClosure, websocket.StatusGoingAway, websocket.StatusNoStatusRcvd:
		return true
	}
	if errors.Is(err, context.Canceled) || errors.Is(err, io.EOF) || errors.Is(err, net.ErrClosed) {
		return true
	}
	return strings.Contains(strings.ToLower(err.Error()), "use of closed network connection")
}

func (c *Ctx) dispatchReadMessage(raw []byte) bool {
	var msg Message
	if uErr := json.Unmarshal(raw, &msg); uErr != nil {
		logger.Warnf("[SockR] Invalid JSON frame from client %s: %v", c.UserID, uErr)
		return true
	}
	reqCopy := msg
	reqCtx := c.cloneForRequest(&reqCopy)
	evNorm := strings.Trim(reqCopy.Event, "/")
	if evNorm == "subscribe" || evNorm == "unsubscribe" || c.dispatchSem == nil {
		c.hub.Router.Dispatch(reqCtx, reqCopy.Event)
		return true
	}
	select {
	case c.dispatchSem <- struct{}{}:
		go func(rc *Ctx, ev string) {
			defer func() { <-c.dispatchSem }()
			c.hub.Router.Dispatch(rc, ev)
		}(reqCtx, reqCopy.Event)
		return true
	case <-c.IsClientClose:
		return false
	}
}

// readPump loops continuously reading incoming WebSocket JSON payloads.
func (c *Ctx) readPump() {
	c.hub.AddClient(c)
	defer func() {
		if rec := recover(); rec != nil {
			logger.Errorf("[SockR] Recovered panic in readPump for client %s: %v", c.UserID, rec)
		}
		c.hub.RemoveClient(c)
		if c.conn != nil {
			_ = c.conn.CloseNow()
		}
		c.Close()
	}()
	c.conn.SetReadLimit(16 * 1024 * 1024)
	readCtx := c.connCtx
	if readCtx == nil {
		readCtx = context.Background()
	}
	for {
		_, raw, err := c.conn.Read(readCtx)
		if err != nil {
			if !isExpectedCloseErr(err) {
				logger.Errorf("WebSocket read error for client %s: %v", c.UserID, err)
			}
			break
		}
		if !c.dispatchReadMessage(raw) {
			return
		}
	}
}

// writePump drains outbound client messages and handles heartbeat pings.
func (c *Ctx) writePump() {
	ticker := time.NewTicker(30 * time.Second)
	defer func() {
		if rec := recover(); rec != nil {
			logger.Errorf("[SockR] Recovered panic in writePump for client %s: %v\n%s", c.UserID, rec, string(debug.Stack()))
		}
		ticker.Stop()
		if c.conn != nil {
			_ = c.conn.CloseNow()
		}
		c.Close()
	}()

	baseCtx := c.connCtx
	if baseCtx == nil {
		baseCtx = context.Background()
	}

	writeFrame := func(raw []byte) error {
		wCtx, cancel := context.WithTimeout(baseCtx, 10*time.Second)
		defer cancel()
		return c.conn.Write(wCtx, websocket.MessageText, raw)
	}

	for {
		select {
		case raw := <-c.sendPrepared:
			if len(raw) == 0 {
				continue
			}
			if err := writeFrame(raw); err != nil {
				if !errors.Is(err, context.Canceled) {
					logger.Errorf("WebSocket prepared write error for client %s: %v", c.UserID, err)
				}
				return
			}

		case msg, ok := <-c.Send:
			if !ok {
				_ = c.conn.Close(websocket.StatusNormalClosure, "")
				return
			}
			raw, err := json.Marshal(msg)
			if err != nil {
				logger.Errorf("WebSocket JSON marshal error for client %s: %v", c.UserID, err)
				continue
			}
			if err := writeFrame(raw); err != nil {
				if !errors.Is(err, context.Canceled) {
					logger.Errorf("WebSocket write error for client %s: %v", c.UserID, err)
				}
				return
			}

		case <-ticker.C:
			pCtx, cancel := context.WithTimeout(baseCtx, 10*time.Second)
			err := c.conn.Ping(pCtx)
			cancel()
			if err != nil {
				if !errors.Is(err, context.Canceled) {
					logger.Debugf("[SockR] Heartbeat ping failed for client %s: %v", c.UserID, err)
				}
				return
			}

		case <-c.IsClientClose:
			return
		}
	}
}

// Close safely terminates the client context and marks connection state closed.
func (c *Ctx) Close() {
	base := c.rootCtx()
	base.mu.Lock()
	defer base.mu.Unlock()

	if base.closed {
		return
	}
	base.closed = true
	if base.connCancel != nil {
		base.connCancel()
	}
	close(base.IsClientClose)
}

// Path returns the event path associated with the current payload request.
func (c *Ctx) Path() string {
	if c.Payload == nil {
		return ""
	}
	return c.Payload.Event
}

// Stream streams message updates from a channel until client closes or cancel channel fires.
func (c *Ctx) Stream(ch <-chan Message, cancelChan <-chan struct{}) {
	for {
		select {
		case <-c.IsClientClose:
			return
		case <-cancelChan:
			return
		case msg, ok := <-ch:
			if !ok {
				return
			}
			c.SafeSend(msg)
		}
	}
}

// PayloadString extracts a string value from the message payload, converting numeric types (float64, int, int64) or json.Number if needed.
func PayloadString(msg *Message, key string) string {
	if msg == nil || msg.Data == nil {
		return ""
	}
	val, ok := msg.Data[key]
	if !ok || val == nil {
		return ""
	}
	switch v := val.(type) {
	case string:
		return strings.TrimSpace(v)
	case float64:
		return strconv.FormatInt(int64(v), 10)
	case int:
		return strconv.Itoa(v)
	case int64:
		return strconv.FormatInt(v, 10)
	case json.Number:
		return v.String()
	default:
		return strings.TrimSpace(fmt.Sprintf("%v", v))
	}
}

// PayloadAs extracts a payload parameter by key and attempts type casting.
func PayloadAs[T any](msg *Message, key string) T {
	if msg == nil || msg.Data == nil {
		var zero T
		return zero
	}
	if val, ok := msg.Data[key].(T); ok {
		return val
	}
	var zero T
	if _, isStr := any(zero).(string); isStr {
		if s := PayloadString(msg, key); s != "" {
			return any(s).(T)
		}
	}
	return zero
}

// PayloadInt64 extracts integer values supporting float64, int, and int64 inputs.
func PayloadInt64(msg *Message, key string) int64 {
	if msg == nil || msg.Data == nil {
		return 0
	}
	val, ok := msg.Data[key]
	if !ok {
		return 0
	}
	switch v := val.(type) {
	case float64:
		return int64(v)
	case int64:
		return v
	case int:
		return int64(v)
	}
	return 0
}

// SafeSend writes a message payload to the client send queue without risking channel write panics.
func (c *Ctx) SafeSend(msg Message) {
	base := c.rootCtx()
	base.mu.Lock()
	defer base.mu.Unlock()

	if base.closed {
		return
	}

	select {
	case <-base.IsClientClose:
		return
	case base.Send <- msg:
	default:
		logger.Warnf("Client %s send queue full, frame dropped", base.UserID)
	}
}

// SafeSendPrepared writes a pre-marshaled JSON payload to the client queue.
func (c *Ctx) SafeSendPrepared(raw []byte) {
	if len(raw) == 0 {
		return
	}
	base := c.rootCtx()
	base.mu.Lock()
	defer base.mu.Unlock()

	if base.closed || base.sendPrepared == nil {
		return
	}

	select {
	case <-base.IsClientClose:
		return
	case base.sendPrepared <- raw:
	default:
		logger.Warnf("Client %s prepared send queue full, frame dropped", base.UserID)
	}
}

// reqID returns the optional correlation ID from the incoming request payload.
func (c *Ctx) reqID() string {
	if c == nil || c.Payload == nil {
		return ""
	}
	return c.Payload.ReqID
}

// Write posts map payload details back to the client event path.
func (c *Ctx) Write(msg map[string]any) {
	c.SafeSend(Message{
		Event: c.Path(),
		Data:  msg,
		ReqID: c.reqID(),
	})
}

// WriteEvent posts a message with an explicit event path to the client.
func (c *Ctx) WriteEvent(event string, data map[string]any) {
	c.SafeSend(Message{
		Event: event,
		Data:  data,
	})
}

// BroadcastEvent posts a message with an explicit event path to all clients connected to the hub.
func (c *Ctx) BroadcastEvent(event string, data map[string]any) {
	if c.hub != nil {
		c.hub.BroadcastEvent(event, data)
	} else {
		c.WriteEvent(event, data)
	}
}

// BroadcastTopic posts a message strictly to clients subscribed to a specific pub/sub topic.
func (c *Ctx) BroadcastTopic(topic string, event string, data map[string]any) {
	if c.hub != nil {
		c.hub.BroadcastTopic(topic, event, data)
	}
}

// Hub returns the parent Hub instance.
func (c *Ctx) Hub() *Hub {
	return c.hub
}

// JSON writes a status code and structured JSON map to the client.
func (c *Ctx) JSON(status int, msg map[string]any) {
	c.SafeSend(Message{
		Event:  c.Path(),
		Data:   msg,
		Status: status,
		ReqID:  c.reqID(),
	})
}

// JSONMap formats variadic key-value arguments into a JSON map response.
func (c *Ctx) JSONMap(status int, kv ...any) {
	res := map[string]any{}
	for i := 0; i < len(kv); i += 2 {
		if i+1 < len(kv) {
			if key, ok := kv[i].(string); ok {
				res[key] = kv[i+1]
			}
		}
	}
	c.JSON(status, res)
}
