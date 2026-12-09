const DEDUPE_WINDOW_MS = 5000;
const recentErrors = new Map<string, number>();
let globalHandlersInstalled = false;

function serializeError(err: any): { message: string; stack: string } {
  if (!err) {
    return { message: "Unknown frontend error", stack: "" };
  }
  if (err instanceof Error) {
    return {
      message: `${err.name || "Error"}: ${err.message || "Unknown error"}`,
      stack: err.stack || "",
    };
  }
  if (typeof err === "string") {
    return { message: err, stack: "" };
  }
  try {
    return {
      message: err.message ? String(err.message) : JSON.stringify(err),
      stack: err.stack ? String(err.stack) : "",
    };
  } catch (_) {
    return { message: String(err), stack: "" };
  }
}

export async function reportClientError({
  boundary = "frontend",
  error = null,
  componentStack = "",
  route = "",
  metadata = null,
}: {
  boundary?: string;
  error?: any;
  componentStack?: string;
  route?: string;
  metadata?: Record<string, any> | null;
} = {}): Promise<{ ok: boolean; id?: number; report_path?: string; deduplicated?: boolean }> {
  try {
    const { message, stack } = serializeError(error);
    const activeRoute =
      route ||
      (typeof window !== "undefined" && window.location
        ? `${window.location.pathname}${window.location.search}`
        : "");

    const key = `${boundary}::${activeRoute}::${message}`;
    const now = Date.now();
    const prev = recentErrors.get(key);
    if (prev && now - prev < DEDUPE_WINDOW_MS) {
      return { ok: true, deduplicated: true };
    }
    recentErrors.set(key, now);
    if (recentErrors.size > 100) {
      for (const [k, ts] of recentErrors.entries()) {
        if (now - ts > DEDUPE_WINDOW_MS * 2) recentErrors.delete(k);
      }
    }

    const payload = {
      boundary: String(boundary || "frontend"),
      route: activeRoute,
      message,
      stack,
      component_stack: String(componentStack || ""),
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent || "" : "",
      metadata: metadata || undefined,
    };

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (typeof window !== "undefined" && window.__UP_SESSION_TOKEN__) {
      headers["X-Auth-Token"] = window.__UP_SESSION_TOKEN__;
    }

    const res = await fetch("/api/client-errors", {
      method: "POST",
      headers,
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return { ok: false };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: data?.status === "ok",
      id: data?.id || 0,
      report_path: data?.report_path || "",
    };
  } catch (_) {
    return { ok: false };
  }
}

export function installGlobalErrorHandlers(): void {
  if (globalHandlersInstalled || typeof window === "undefined") return;
  globalHandlersInstalled = true;

  window.addEventListener("error", (event) => {
    const msg = event?.message || event?.error?.message || "";
    if (typeof msg === "string" && msg.includes("ResizeObserver loop")) {
      return;
    }
    void reportClientError({
      boundary: "window:onerror",
      error: event?.error || new Error(msg || "Uncaught window error"),
      metadata: {
        filename: event?.filename || "",
        lineno: event?.lineno || 0,
        colno: event?.colno || 0,
      },
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event?.reason;
    void reportClientError({
      boundary: "window:unhandledrejection",
      error: reason instanceof Error ? reason : new Error(String(reason || "Unhandled promise rejection")),
    });
  });
}
