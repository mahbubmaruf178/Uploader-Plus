/**
 * @file notifications/signals.ts
 * @description State signals and WebSocket listeners for the Dedicated Notification EventBus
 * and the separate Developer Logs view.
 *
 * Responsibilities:
 * - Querying persisted user notifications via `notification/list`, `notification/clear`, `notification/export`.
 * - Querying raw developer logs strictly on the `RAW_LOGS` tab via `system/logs*`.
 * - Subscribing exclusively to `notification/event` (never `system/log-event`) for live feed updates,
 *   unread badge counts, and floating toast notifications.
 */

import { signal, batch } from "@/lib/signal";
import { showAlert } from "@/lib/dialog";
import ws from "@/lib/ws";
import type { NotificationItem } from "@/types/app";

const TOAST_MUTE_STORAGE_KEY = "up_mute_toasts_v1";
const TOAST_FILTER_STORAGE_KEY = "up_toast_filter_v1";

// --- State Signals ---
export const logsSignal = signal<NotificationItem[]>([]);
export const totalLogsSignal = signal<number>(0);
export const loadingSignal = signal<boolean>(false);

// Active Tab in Notifications Center: "ALL" | "UPLOADS" | "DOWNLOADS" | "ERRORS" | "RAW_LOGS"
export const viewTabSignal = signal<string>("ALL");

export const filterLevelSignal = signal<string>("ALL");
export const searchQuerySignal = signal<string>("");
export const pageSignal = signal<number>(1);
export const pageSizeSignal = signal<number>(50);

export const selectedLogSignal = signal<NotificationItem | null>(null); // for detail modal

// Active floating toast notifications (structured Notification objects)
export const toastsSignal = signal<NotificationItem[]>([]);
export const unreadCountSignal = signal<number>(0);

// Mute toasts toggle from localStorage
let storedMute = false;
let storedFilterMode = "important";
try {
  storedMute = localStorage.getItem(TOAST_MUTE_STORAGE_KEY) === "true";
  storedFilterMode = localStorage.getItem(TOAST_FILTER_STORAGE_KEY) || "important";
} catch (_) {}

export const muteToastsSignal = signal<boolean>(storedMute);

export const toggleMuteToasts = (): void => {
  const next = !muteToastsSignal.value;
  muteToastsSignal.value = next;
  try {
    localStorage.setItem(TOAST_MUTE_STORAGE_KEY, String(next));
  } catch (_) {}
};

// Toast Filter Mode: "important" (default, all EventBus notifications) | "errors_only"
export const toastFilterSignal = signal<string>(storedFilterMode);

export const setToastFilter = (mode: string): void => {
  toastFilterSignal.value = mode;
  try {
    localStorage.setItem(TOAST_FILTER_STORAGE_KEY, mode);
  } catch (_) {}
};

export const dismissToast = (id: string | number): void => {
  toastsSignal.value = toastsSignal.value.filter((t) => t.id !== id);
};

export const clearAllToasts = (): void => {
  toastsSignal.value = [];
};

export const markAllRead = (): void => {
  unreadCountSignal.value = 0;
};

// --- API Calls ---

export const fetchLogs = async (): Promise<void> => {
  loadingSignal.value = true;
  try {
    const tab = viewTabSignal.value;
    const isRaw = tab === "RAW_LOGS";

    if (isRaw) {
      const res = await ws.request("system/logs", {
        page: pageSignal.value,
        limit: pageSizeSignal.value,
        level: filterLevelSignal.value,
        search: searchQuerySignal.value.trim(),
        mode: "raw",
        only_notifications: false,
      });

      if (res && res.status === "ok") {
        const list = Array.isArray(res.logs) ? (res.logs as NotificationItem[]) : [];
        batch(() => {
          logsSignal.value = list;
          totalLogsSignal.value = Number(res.total) || 0;
        });
      }
      return;
    }

    const res = await ws.request("notification/list", {
      page: pageSignal.value,
      limit: pageSizeSignal.value,
      category: tab,
      search: searchQuerySignal.value.trim(),
    });

    if (res && res.status === "ok") {
      const list = Array.isArray(res.notifications)
        ? (res.notifications as NotificationItem[])
        : Array.isArray(res.logs)
          ? (res.logs as NotificationItem[])
          : [];
      batch(() => {
        logsSignal.value = list;
        totalLogsSignal.value = Number(res.total) || 0;
      });
    }
  } catch (err) {
    console.error("Failed to fetch notifications:", err);
  } finally {
    loadingSignal.value = false;
  }
};

export const clearLogs = async (): Promise<void> => {
  const isRaw = viewTabSignal.value === "RAW_LOGS";
  try {
    const endpoint = isRaw ? "system/logs-clear" : "notification/clear";
    const res = await ws.request(endpoint, {});
    if (res && res.status === "ok") {
      batch(() => {
        logsSignal.value = [];
        totalLogsSignal.value = 0;
        if (!isRaw) {
          unreadCountSignal.value = 0;
        }
      });
    } else {
      void showAlert({
        title: isRaw ? "Failed to Clear Developer Logs" : "Failed to Clear Notifications",
        message: res?.message || "Server rejected the clear request.",
        variant: "error",
      });
    }
  } catch (err: any) {
    console.error("Failed to clear notifications:", err);
    void showAlert({
      title: isRaw ? "Failed to Clear Developer Logs" : "Failed to Clear Notifications",
      message: err?.message || "An unexpected error occurred while clearing.",
      variant: "error",
    });
  }
};

export const exportLogs = async (): Promise<void> => {
  const isRaw = viewTabSignal.value === "RAW_LOGS";
  try {
    const endpoint = isRaw ? "system/logs-export" : "notification/export";
    const res = await ws.request(endpoint, {});
    if (res && res.status === "ok" && typeof res.content === "string") {
      const blob = new Blob([res.content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        res.filename ||
        (isRaw
          ? `uploaderplus-logs-${new Date().toISOString().slice(0, 10)}.txt`
          : `uploaderplus-notifications-${new Date().toISOString().slice(0, 10)}.txt`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } else {
      void showAlert({
        title: isRaw ? "Failed to Export Developer Logs" : "Failed to Export Notifications",
        message: res?.message || "Server did not return exportable content.",
        variant: "error",
      });
    }
  } catch (err: any) {
    console.error("Failed to export notifications:", err);
    void showAlert({
      title: isRaw ? "Failed to Export Developer Logs" : "Failed to Export Notifications",
      message: err?.message || "An unexpected error occurred while exporting.",
      variant: "error",
    });
  }
};

// --- Dedicated Notification EventBus WebSocket Delivery ---

const seenToastIDs = new Set<string | number>();

const matchesActiveNotificationTab = (entry: NotificationItem | null | undefined, tab: string): boolean => {
  if (!entry) return false;
  const cat = String(entry.category || "").toUpperCase();
  const sev = String(entry.severity || "").toLowerCase();

  switch (tab) {
    case "ALL":
      return true;
    case "DOWNLOADS":
      return cat === "DOWNLOAD";
    case "UPLOADS":
      return cat === "UPLOAD";
    case "ERRORS":
      return sev === "error" || cat === "ERROR";
    default:
      return false;
  }
};

export const showToastNotification = (entry: NotificationItem | null | undefined): void => {
  if (!entry || muteToastsSignal.value) return;

  const severity = String(entry.severity || "info").toLowerCase();
  const category = String(entry.category || "").toUpperCase();
  const mode = toastFilterSignal.value;

  if (mode === "errors_only" && severity !== "error" && category !== "ERROR") {
    return;
  }

  const toastId =
    entry.id || `toast_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  if (seenToastIDs.has(toastId)) {
    return;
  }
  seenToastIDs.add(toastId);
  if (seenToastIDs.size > 200) {
    const first = seenToastIDs.values().next().value;
    if (first !== undefined) {
      seenToastIDs.delete(first);
    }
  }

  const durationMs =
    severity === "error" ? 7000 : severity === "warn" ? 5000 : 4000;

  const newToast: NotificationItem = {
    ...entry,
    id: toastId,
    level: severity.toUpperCase(),
    timestamp: entry.timestamp || new Date().toISOString(),
  };

  toastsSignal.value = [newToast, ...toastsSignal.value.slice(0, 3)];

  setTimeout(() => {
    dismissToast(toastId);
  }, durationMs);
};

let isWsInitialized = false;

export const initLogWebSocket = (): (() => void) | undefined => {
  if (isWsInitialized) return;
  isWsInitialized = true;

  const onNotificationEvent = (msg: any) => {
    const entry: NotificationItem | undefined = msg?.data || msg;
    if (!entry || !entry.type) return;

    // Increment unread count when user is not currently on the Notifications page
    if (window.location.pathname !== "/notifications") {
      unreadCountSignal.value = unreadCountSignal.value + 1;
    }

    const tab = viewTabSignal.value;
    if (tab !== "RAW_LOGS" && pageSignal.value === 1 && matchesActiveNotificationTab(entry, tab)) {
      const search = searchQuerySignal.value.trim().toLowerCase();
      const matchesSearch =
        !search ||
        String(entry.title || "").toLowerCase().includes(search) ||
        String(entry.message || "").toLowerCase().includes(search) ||
        String(entry.host || "").toLowerCase().includes(search) ||
        String(entry.file_name || "").toLowerCase().includes(search);

      if (matchesSearch) {
        const exists = logsSignal.value.some((item) => item.id && item.id === entry.id);
        if (!exists) {
          logsSignal.value = [entry, ...logsSignal.value.slice(0, pageSizeSignal.value - 1)];
          totalLogsSignal.value = totalLogsSignal.value + 1;
        }
      }
    }

    showToastNotification(entry);
  };

  const onNotificationCleared = () => {
    if (viewTabSignal.value !== "RAW_LOGS") {
      batch(() => {
        logsSignal.value = [];
        totalLogsSignal.value = 0;
        unreadCountSignal.value = 0;
      });
    }
  };

  const onSystemLogsCleared = () => {
    if (viewTabSignal.value === "RAW_LOGS") {
      batch(() => {
        logsSignal.value = [];
        totalLogsSignal.value = 0;
      });
    }
  };

  ws.on("notification/event", onNotificationEvent);
  ws.on("notification/cleared", onNotificationCleared);
  ws.on("system/logs-cleared", onSystemLogsCleared);

  return () => {
    ws.off("notification/event", onNotificationEvent);
    ws.off("notification/cleared", onNotificationCleared);
    ws.off("system/logs-cleared", onSystemLogsCleared);
    isWsInitialized = false;
  };
};
