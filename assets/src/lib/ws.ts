import type { WSGroupRouter, WSResponse } from "@/types/app";

const MAX_QUEUE_SIZE = 100;
const RECONNECT_BACKOFF_MS = [1000, 2000, 4000, 8000, 15000] as const;

interface PendingRequest {
  reqId: string;
  eventType: string;
  data: any;
  resolve: (res: WSResponse) => void;
  timer: ReturnType<typeof setTimeout>;
  sent: boolean;
  sentOnConnId: number;
}

class WebSocketEventHandler {
  userId = "anonymous";
  handlers: Record<string, Set<(data?: any) => void>> = {};
  groups: Record<string, WSGroupRouter> = {};
  socket: WebSocket | null = null;
  queue: Array<[string, any, string?]> = [];
  activeSubscriptions = new Map<string, number>();
  _manualClose = false;
  _reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  _connSeq = 0;
  _failedConnects = 0;
  _reconnectAttempt = 0;
  _reqCounter = 0;
  _pendingRequests = new Map<string, PendingRequest>();
  _customHost: string | null = null;
  _customPort: number | null = null;

  constructor() {
    this.on("settings/updated", (payload: any) => {
      const s = payload?.settings || payload;
      if (!s || typeof s !== "object") return;
      const nextHost = typeof s.ServerHost === "string" && s.ServerHost.trim() ? s.ServerHost.trim() : null;
      const nextPort = Number(s.ServerPort);
      if (nextHost) {
        window.__UP_SERVER_HOST__ = nextHost;
      }
      if (Number.isInteger(nextPort) && nextPort > 0 && nextPort <= 65535) {
        window.__UP_SERVER_PORT__ = nextPort;
      }
    });
    this.connect();
  }

  private _normalizeClientHost(rawHost?: string | null): string {
    const h = (rawHost || "").trim();
    if (!h || h === "0.0.0.0" || h === "::" || h === "[::]") {
      return window.location.hostname || "127.0.0.1";
    }
    return h.includes(":") && !h.startsWith("[") ? `[${h}]` : h;
  }

  /**
   * Resolves the active WebSocket `host:port` dynamically from:
   * 1) Explicit runtime override via `setEndpoint(host, port)`
   * 2) Browser `window.location.host` (automatically follows whatever host/port the UI was served on)
   * 3) Server-injected `config.toml` values (`window.__UP_SERVER_HOST__` / `window.__UP_SERVER_PORT__`)
   */
  resolveHostPort(): string {
    if (this._customHost || this._customPort) {
      const h = this._normalizeClientHost(
        this._customHost || window.location.hostname || window.__UP_SERVER_HOST__ || "127.0.0.1"
      );
      const p = this._customPort || Number(window.location.port) || Number(window.__UP_SERVER_PORT__) || 8080;
      return `${h}:${p}`;
    }

    if (window.location.host) {
      return window.location.host;
    }

    const cfgHost = this._normalizeClientHost(window.__UP_SERVER_HOST__ || "127.0.0.1");
    const cfgPort = Number(window.__UP_SERVER_PORT__) || 8080;
    return `${cfgHost}:${cfgPort}`;
  }

  /**
   * Dynamically switches the target WebSocket host/port and reconnects immediately.
   */
  setEndpoint(host?: string | null, port?: number | null) {
    this._customHost = host ? host.trim() : null;
    this._customPort = port && port > 0 && port <= 65535 ? Math.floor(port) : null;
    if (this._customHost) window.__UP_SERVER_HOST__ = this._customHost;
    if (this._customPort) window.__UP_SERVER_PORT__ = this._customPort;
    this._reconnectAttempt = 0;
    this.connect();
  }

  addMessage(msg: string, type: "log" | "info" | "warn" | "error" = "log") {
    const fn = console[type] || console.log;
    fn(`[${type.toUpperCase()}] ${msg}`);
  }

  private _enqueue(item: [string, any, string?]) {
    this.queue.push(item);
    if (this.queue.length > MAX_QUEUE_SIZE) {
      this.queue.splice(0, this.queue.length - MAX_QUEUE_SIZE);
    }
  }

  _clearReconnectTimer() {
    if (this._reconnectTimer !== null) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }

  _detachAndCloseSocket(sock: WebSocket | null) {
    if (!sock) return;
    sock.onopen = null;
    sock.onmessage = null;
    sock.onerror = null;
    sock.onclose = null;
    try {
      if (sock.readyState === WebSocket.OPEN || sock.readyState === WebSocket.CONNECTING) {
        sock.close();
      }
    } catch (_) {}
  }

  _failAllPending(message: string) {
    for (const [reqId, pending] of Array.from(this._pendingRequests.entries())) {
      this._pendingRequests.delete(reqId);
      clearTimeout(pending.timer);
      try {
        pending.resolve({ status: "error", message });
      } catch (_) {}
    }
  }

  disconnect() {
    this._manualClose = true;
    this._clearReconnectTimer();
    this._failedConnects = 0;
    this._reconnectAttempt = 0;
    this.queue = [];
    if (this.socket) {
      const prev = this.socket;
      this.socket = null;
      this._detachAndCloseSocket(prev);
    }
    this._failAllPending("WebSocket disconnected");
    this._emit("ws/close");
  }

  _scheduleReconnect() {
    this._clearReconnectTimer();
    if (this._manualClose) return;
    if (window.__UP_AUTH_REQUIRED__ && !window.__UP_SESSION_TOKEN__ && !window.__UP_AUTHENTICATED__) return;
    const delayMs =
      RECONNECT_BACKOFF_MS[Math.min(this._reconnectAttempt, RECONNECT_BACKOFF_MS.length - 1)];
    this._reconnectAttempt += 1;
    this.addMessage(
      `WebSocket connection closed. Reconnecting in ${delayMs / 1000}s...`,
      "warn"
    );
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (!this._manualClose) this.connect();
    }, delayMs);
  }

  async _verifyAuthBeforeReconnect(closedSock: WebSocket) {
    try {
      const res = await fetch("/api/auth/status", { credentials: "same-origin" });
      if (this._manualClose || this.socket !== closedSock) return;
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (this._manualClose || this.socket !== closedSock) return;
        if (data.auth_required && !data.authenticated) {
          this.addMessage("Session expired or revoked. Stopping WebSocket reconnect.", "warn");
          window.__UP_SESSION_TOKEN__ = "";
          window.__UP_AUTHENTICATED__ = false;
          this._manualClose = true;
          this._clearReconnectTimer();
          this._failedConnects = 0;
          this._reconnectAttempt = 0;
          this.queue = [];
          this._failAllPending("Session expired");
          this._emit("ws/auth-expired");
          return;
        }
      }
    } catch (_) {}
    if (this._manualClose || this.socket !== closedSock) return;
    this._scheduleReconnect();
  }

  connect(explicitToken?: string) {
    this._manualClose = false;
    this._clearReconnectTimer();

    if (explicitToken !== undefined) {
      window.__UP_SESSION_TOKEN__ = explicitToken;
    }
    const tokenVal = window.__UP_SESSION_TOKEN__ || "";
    if (window.__UP_AUTH_REQUIRED__ && !tokenVal && !window.__UP_AUTHENTICATED__) {
      this.addMessage("Authentication required. Deferring WebSocket connection.", "info");
      return;
    }

    if (this.socket) {
      const prev = this.socket;
      this.socket = null;
      this._detachAndCloseSocket(prev);
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = this.resolveHostPort();
    const token = tokenVal ? `?token=${encodeURIComponent(tokenVal)}` : "";
    const connId = ++this._connSeq;
    const sock = new WebSocket(`${protocol}//${host}/ws${token}`);
    let sockOpened = false;
    this.socket = sock;

    sock.onopen = () => {
      if (this.socket !== sock) return;
      sockOpened = true;
      this._failedConnects = 0;
      this._reconnectAttempt = 0;
      this.addMessage("WebSocket connection opened.", "info");

      for (const topic of this.activeSubscriptions.keys()) {
        this.send("subscribe", { topic });
      }

      const queued = this.queue.splice(0);
      for (const item of queued) {
        const [eventType, data, reqId] = item;
        if (reqId) {
          const pending = this._pendingRequests.get(reqId);
          if (!pending) continue;
          try {
            sock.send(JSON.stringify({ event: eventType, data, req_id: reqId }));
            pending.sent = true;
            pending.sentOnConnId = connId;
          } catch (_) {
            this._enqueue(item);
          }
        } else {
          this.send(eventType, data);
        }
      }

      for (const pending of this._pendingRequests.values()) {
        if (pending.sent && pending.sentOnConnId !== connId) {
          try {
            sock.send(
              JSON.stringify({
                event: pending.eventType,
                data: pending.data,
                req_id: pending.reqId,
              })
            );
            pending.sentOnConnId = connId;
          } catch (_) {}
        }
      }

      this._emit("ws/open");
    };

    sock.onmessage = (event) => {
      if (this.socket !== sock) return;
      this._onMessage(event);
    };

    sock.onerror = (err) => {
      if (this.socket !== sock) return;
      const errMsg = (err as any)?.message || "connection error";
      this.addMessage(`WebSocket error: ${errMsg}`, "error");
      this._emit("ws/error", err);
    };

    sock.onclose = () => {
      if (this.socket !== sock) return;
      this._emit("ws/close");
      if (this._manualClose) return;
      if (window.__UP_AUTH_REQUIRED__ && !window.__UP_SESSION_TOKEN__ && !window.__UP_AUTHENTICATED__) return;

      if (!sockOpened) {
        this._failedConnects += 1;
        if (this._failedConnects >= 2) {
          this._verifyAuthBeforeReconnect(sock);
          return;
        }
      }

      this._scheduleReconnect();
    };
  }

  _emit(eventType: string, data?: any): boolean {
    const set = this.handlers[eventType];
    if (set && set.size > 0) {
      for (const fn of Array.from(set)) {
        try {
          fn(data);
        } catch (err) {
          console.error(`Error in WebSocket handler for [${eventType}]:`, err);
        }
      }
      return true;
    }
    return false;
  }

  _onMessage(event: MessageEvent) {
    try {
      const message = JSON.parse(event.data);
      const { event: eventType, data, status, req_id: reqId } = message;

      if (data && typeof data === "object" && status !== undefined && data.status === undefined) {
        data.status = status;
      }

      const resolvedPayload =
        data && typeof data === "object"
          ? data
          : status !== undefined
          ? { status, data }
          : data || {};

      if (reqId) {
        const pending = this._pendingRequests.get(reqId);
        if (pending) {
          this._pendingRequests.delete(reqId);
          clearTimeout(pending.timer);
          pending.resolve(resolvedPayload);
        }
      } else {
        for (const [key, pending] of this._pendingRequests.entries()) {
          if (pending.eventType === eventType) {
            this._pendingRequests.delete(key);
            clearTimeout(pending.timer);
            pending.resolve(resolvedPayload);
            break;
          }
        }
      }

      this._emit(eventType, data);

      if (data && typeof data === "object" && data.event && data.event !== eventType) {
        this._emit(data.event, data);
      }
    } catch (err) {
      console.error("Failed to parse or dispatch message:", event.data, err);
    }
  }

  on(eventType: string, handler: (data?: any) => void) {
    if (!this.handlers[eventType]) {
      this.handlers[eventType] = new Set();
    }
    this.handlers[eventType].add(handler);
    return this;
  }

  listen(eventType: string, handler: (data?: any) => void): () => void {
    this.on(eventType, handler);
    return () => this.off(eventType, handler);
  }

  off(eventType: string, handler?: (data?: any) => void) {
    const set = this.handlers[eventType];
    if (set) {
      if (handler) {
        set.delete(handler);
      } else {
        set.clear();
      }
      if (set.size === 0) {
        delete this.handlers[eventType];
      }
    }
    return this;
  }

  request<T = any>(eventType: string, data?: any, timeoutMs = 12000): Promise<WSResponse<T>> {
    return new Promise((resolve) => {
      const reqId = `req_${++this._reqCounter}_${Date.now()}`;
      let settled = false;

      const finish = (resData: WSResponse<T>) => {
        if (settled) return;
        settled = true;
        this._pendingRequests.delete(reqId);
        clearTimeout(timer);
        for (let i = this.queue.length - 1; i >= 0; i--) {
          if (this.queue[i][2] === reqId) {
            this.queue.splice(i, 1);
          }
        }
        resolve(resData || {});
      };

      const timer = setTimeout(() => {
        finish({ status: "error", message: `Request ${eventType} timed out (check server connection)` });
      }, timeoutMs);

      const pending: PendingRequest = {
        reqId,
        eventType,
        data,
        resolve: finish,
        timer,
        sent: false,
        sentOnConnId: 0,
      };
      this._pendingRequests.set(reqId, pending);

      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        try {
          this.socket.send(JSON.stringify({ event: eventType, data, req_id: reqId }));
          pending.sent = true;
          pending.sentOnConnId = this._connSeq;
        } catch (_) {
          this._enqueue([eventType, data, reqId]);
        }
      } else {
        this.addMessage(`WebSocket not open. Queuing: ${eventType}`, "warn");
        this._enqueue([eventType, data, reqId]);
      }
    });
  }

  get<T = any>(eventType: string, data?: any): Promise<WSResponse<T>> {
    return this.request<T>(eventType, data);
  }

  group(groupName: string): WSGroupRouter {
    if (!this.groups[groupName]) {
      this.groups[groupName] = {
        on: (subEvent, handler) => this.on(`${groupName}/${subEvent}`, handler),
        off: (subEvent, handler) => this.off(`${groupName}/${subEvent}`, handler),
        listen: (subEvent, handler) => this.listen(`${groupName}/${subEvent}`, handler),
        send: (subEvent, data) => this.send(`${groupName}/${subEvent}`, data),
        get: <T = any>(subEvent: string, data?: any) => this.request<T>(`${groupName}/${subEvent}`, data),
      };
    }
    return this.groups[groupName];
  }

  subscribe(topic: string) {
    if (!topic) return;
    const count = this.activeSubscriptions.get(topic) ?? 0;
    this.activeSubscriptions.set(topic, count + 1);
    if (count === 0) {
      this.send("subscribe", { topic });
    }
  }

  unsubscribe(topic: string) {
    if (!topic) return;
    const count = this.activeSubscriptions.get(topic) ?? 0;
    if (count <= 0) return;
    if (count === 1) {
      this.activeSubscriptions.delete(topic);
      this.send("unsubscribe", { topic });
    } else {
      this.activeSubscriptions.set(topic, count - 1);
    }
  }

  send(eventType: string, data?: any) {
    const payload = JSON.stringify({ event: eventType, data });
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(payload);
    } else {
      this.addMessage(`WebSocket not open. Queuing: ${eventType}`, "warn");
      this._enqueue([eventType, data]);
    }
  }
}

const handler = new WebSocketEventHandler();
export default handler;
