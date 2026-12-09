package sockr

import (
	"context"
	"encoding/json"
	"net/http"
	"sync"

	"uploaderplus/pkg/logger"

	"github.com/coder/websocket"
	"github.com/google/uuid"
)

// Hub manages active WebSocket client connections and routes incoming events.
type Hub struct {
	Router         *Router
	clients        map[*Ctx]bool
	topics         map[string]map[*Ctx]bool // topic -> set of clients
	clientTopics   map[*Ctx]map[string]bool // client -> set of topics
	mu             sync.RWMutex
	AuthToken      string
	tokenValidator func(token string) bool
}

// NewHub instantiates a new Hub initialized with a router.
func NewHub(router *Router) *Hub {
	h := &Hub{
		Router:       router,
		clients:      make(map[*Ctx]bool),
		topics:       make(map[string]map[*Ctx]bool),
		clientTopics: make(map[*Ctx]map[string]bool),
	}
	h.registerBuiltinRoutes()
	return h
}

// registerBuiltinRoutes registers standard pub/sub topic subscription endpoints.
func (h *Hub) registerBuiltinRoutes() {
	if h.Router == nil {
		return
	}
	h.Router.On("subscribe", func(c *Ctx) {
		topic := c.Payload.StringVal("topic")
		if topic != "" {
			h.Subscribe(c, topic)
			c.Write(Msg{
				"status":  "ok",
				"message": "Subscribed to " + topic,
				"topic":   topic,
			})
		}
	})
	h.Router.On("unsubscribe", func(c *Ctx) {
		topic := c.Payload.StringVal("topic")
		if topic != "" {
			h.Unsubscribe(c, topic)
			c.Write(Msg{
				"status":  "ok",
				"message": "Unsubscribed from " + topic,
				"topic":   topic,
			})
		}
	})
}

// SetAuthToken configures a secret token that clients must provide upon WebSocket upgrade.
func (h *Hub) SetAuthToken(token string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.AuthToken = token
}

// SetTokenValidator configures a dynamic validation function for client tokens.
func (h *Hub) SetTokenValidator(fn func(token string) bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.tokenValidator = fn
}

// ServeHTTP upgrades HTTP requests to WebSocket connections and boots background pumps.
func (h *Hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h.mu.RLock()
	validator := h.tokenValidator
	expectedToken := h.AuthToken
	h.mu.RUnlock()

	clientToken := r.URL.Query().Get("token")
	if clientToken == "" {
		clientToken = r.Header.Get("X-Auth-Token")
	}
	if clientToken == "" {
		if c, err := r.Cookie("up_session"); err == nil {
			clientToken = c.Value
		}
	}

	// Authenticate client token if validator or auth token is configured
	if validator != nil {
		if !validator(clientToken) {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
	} else if expectedToken != "" {
		if clientToken != expectedToken {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
	}

	if !isAllowedOriginForRequest(r) {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}

	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		InsecureSkipVerify: true, // Origin already strictly validated above via isAllowedOriginForRequest
	})
	if err != nil {
		logger.Errorf("WebSocket upgrade failed: %v", err)
		return
	}

	userID := uuid.New().String()
	connCtx, connCancel := context.WithCancel(context.Background())

	client := &Ctx{
		hub:           h,
		conn:          conn,
		connCtx:       connCtx,
		connCancel:    connCancel,
		Send:          make(chan Message, 256),
		sendPrepared:  make(chan []byte, 256),
		IsClientClose: make(chan struct{}),
		dispatchSem:   make(chan struct{}, 8),
		UserID:        userID,
		sessionToken:  clientToken,
	}

	go client.readPump()
	client.writePump()
}

// AddClient registers a connected client context in the hub registry and sends a welcome event.
func (h *Hub) AddClient(client *Ctx) {
	h.mu.Lock()
	h.clients[client] = true
	total := len(h.clients)
	h.mu.Unlock()

	logger.Infof("Client connected (%s). Total clients: %d", client.UserID, total)
	client.SafeSend(Message{
		Event: "welcome",
		Data:  map[string]any{"message": "Welcome to the server!"},
	})
}

// RemoveClient unregisters a client session and cleans up its topic subscriptions.
func (h *Hub) RemoveClient(client *Ctx) {
	h.mu.Lock()
	delete(h.clients, client)

	// Clean up all active topic subscriptions for this client
	if topics, ok := h.clientTopics[client]; ok {
		for topic := range topics {
			if h.topics[topic] != nil {
				delete(h.topics[topic], client)
				if len(h.topics[topic]) == 0 {
					delete(h.topics, topic)
				}
			}
		}
		delete(h.clientTopics, client)
	}

	total := len(h.clients)
	h.mu.Unlock()

	logger.Infof("Client disconnected (%s). Total clients: %d", client.UserID, total)
}

// Subscribe adds a client to a named pub/sub topic channel if the client is still connected.
func (h *Hub) Subscribe(client *Ctx, topic string) {
	if client == nil || topic == "" {
		return
	}
	client = client.rootCtx()
	h.mu.Lock()
	defer h.mu.Unlock()

	if !h.clients[client] {
		return
	}

	if h.topics[topic] == nil {
		h.topics[topic] = make(map[*Ctx]bool)
	}
	h.topics[topic][client] = true

	if h.clientTopics[client] == nil {
		h.clientTopics[client] = make(map[string]bool)
	}
	h.clientTopics[client][topic] = true
}

// DisconnectByToken immediately closes all WebSocket clients authenticated with token.
func (h *Hub) DisconnectByToken(token string) {
	if token == "" {
		return
	}
	h.mu.RLock()
	var targets []*Ctx
	for c := range h.clients {
		if c.sessionToken == token {
			targets = append(targets, c)
		}
	}
	h.mu.RUnlock()

	for _, c := range targets {
		c.Close()
		if c.conn != nil {
			_ = c.conn.Close(websocket.StatusNormalClosure, "session closed")
		}
	}
}

// DisconnectAllExcept closes every WebSocket client whose session token does not match keepToken.
func (h *Hub) DisconnectAllExcept(keepToken string) {
	h.mu.RLock()
	var targets []*Ctx
	for c := range h.clients {
		if keepToken == "" || c.sessionToken != keepToken {
			targets = append(targets, c)
		}
	}
	h.mu.RUnlock()

	for _, c := range targets {
		c.Close()
		if c.conn != nil {
			_ = c.conn.Close(websocket.StatusNormalClosure, "session closed")
		}
	}
}

// CloseAll disconnects all active WebSocket clients during graceful server shutdown.
func (h *Hub) CloseAll() {
	h.DisconnectAllExcept("")
}

// Unsubscribe removes a client from a named pub/sub topic channel.
func (h *Hub) Unsubscribe(client *Ctx, topic string) {
	if client == nil || topic == "" {
		return
	}
	client = client.rootCtx()
	h.mu.Lock()
	defer h.mu.Unlock()

	if h.topics[topic] != nil {
		delete(h.topics[topic], client)
		if len(h.topics[topic]) == 0 {
			delete(h.topics, topic)
		}
	}
	if h.clientTopics[client] != nil {
		delete(h.clientTopics[client], topic)
	}
}

// ClientCount returns the number of active connected WebSocket clients.
func (h *Hub) ClientCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients)
}

// TopicClientCount returns the number of active subscribers on a given topic channel.
func (h *Hub) TopicClientCount(topic string) int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.topics[topic])
}

func prepareBroadcastMessage(event string, data map[string]any) []byte {
	raw, err := json.Marshal(Message{
		Event: event,
		Data:  data,
	})
	if err != nil {
		return nil
	}
	return raw
}

// BroadcastEvent pre-marshals an event once and sends it to all connected clients in the hub.
func (h *Hub) BroadcastEvent(event string, data map[string]any) {
	h.mu.RLock()
	clientCount := len(h.clients)
	if clientCount == 0 {
		h.mu.RUnlock()
		return
	}
	targets := make([]*Ctx, 0, clientCount)
	for client := range h.clients {
		targets = append(targets, client)
	}
	h.mu.RUnlock()

	if pm := prepareBroadcastMessage(event, data); pm != nil {
		for _, client := range targets {
			client.SafeSendPrepared(pm)
		}
		return
	}

	msg := Message{Event: event, Data: data}
	for _, client := range targets {
		client.SafeSend(msg)
	}
}

// BroadcastTopic pre-marshals an event once and sends it strictly to clients subscribed to the given topic.
func (h *Hub) BroadcastTopic(topic string, event string, data map[string]any) {
	h.mu.RLock()
	subscribers := h.topics[topic]
	if len(subscribers) == 0 {
		h.mu.RUnlock()
		return
	}
	targets := make([]*Ctx, 0, len(subscribers))
	for client := range subscribers {
		targets = append(targets, client)
	}
	h.mu.RUnlock()

	if pm := prepareBroadcastMessage(event, data); pm != nil {
		for _, client := range targets {
			client.SafeSendPrepared(pm)
		}
		return
	}

	msg := Message{Event: event, Data: data}
	for _, client := range targets {
		client.SafeSend(msg)
	}
}
