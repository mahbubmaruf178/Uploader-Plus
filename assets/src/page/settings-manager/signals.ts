/**
 * State signals and configuration management for core server settings.
 */

import { signal, computed, batch } from "@/lib/signal";
import ws from "@/lib/ws";
import type { AppSettings, AutostartStatus, WSResponse } from "@/types/app";

export interface SettingsFeedback {
  type: "success" | "error";
  message: string;
}

export interface DiagnosticTestLog {
  id: string;
  timestamp: string;
  status: string;
  latency: number;
  message: string;
}

// --- State Signals ---
export const settingsSignal = signal<AppSettings | null>(null);
export const draftSettingsSignal = signal<AppSettings | null>(null);
export const resolvedDirSignal = signal<string>("");
export const diskInfoSignal = signal<Record<string, any> | null>(null);
export const systemInfoSignal = signal<Record<string, any> | null>(null);

// System Startup / Autorun state
export const autostartSignal = signal<AutostartStatus | null>(null);
export const autostartSavingSignal = signal<boolean>(false);
export const autostartFeedbackSignal = signal<SettingsFeedback | null>(null);

// Runtime Engine & Restart / Crash-Guard status
export const runtimeBitTorrentEnabledSignal = signal<boolean>(true);
export const restartRequiredSignal = signal<boolean>(false);
export const restartingAppSignal = signal<boolean>(false);
export const crashGuardActiveSignal = signal<boolean>(false);
export const recoveredFromCrashSignal = signal<boolean>(false);
export const serverPidSignal = signal<number | null>(null);

let restartPollTimer: ReturnType<typeof setTimeout> | null = null;

const applyRuntimeMeta = (res: any): void => {
  if (!res) return;
  const rt = res.runtime;
  if (rt && typeof rt === "object") {
    if (typeof rt.bittorrent_enabled === "boolean") {
      runtimeBitTorrentEnabledSignal.value = rt.bittorrent_enabled;
    }
    if (typeof rt.restart_required === "boolean") {
      restartRequiredSignal.value = rt.restart_required;
    }
    if (typeof rt.crash_guard_active === "boolean") {
      crashGuardActiveSignal.value = rt.crash_guard_active;
    }
    if (typeof rt.recovered_from_crash === "boolean") {
      recoveredFromCrashSignal.value = rt.recovered_from_crash;
    }
    if (typeof rt.pid === "number" && rt.pid > 0) {
      serverPidSignal.value = rt.pid;
    }
  } else if (typeof res.restart_required === "boolean") {
    restartRequiredSignal.value = res.restart_required;
  }
};

export const activeTabSignal = signal<string>("HTTP"); // "HTTP" | "TORRENT" | "LIMITS" | "STORAGE" | "SYSTEM" | "SECURITY" | "DIAGNOSTICS"
export const loadingSignal = signal<boolean>(false);
export const savingSignal = signal<boolean>(false);
export const saveStatusSignal = signal<SettingsFeedback | null>(null);

// Connection Diagnostic Tester
export const wsStateSignal = signal<string>("connecting");
export const testRunningSignal = signal<boolean>(false);
export const testResultSignal = signal<WSResponse | null>(null);
export const testLogsSignal = signal<DiagnosticTestLog[]>([]);
export const latencySignal = signal<number | null>(null);

const MAX_TEST_LOGS = 50;

let testStartTime: number | null = null;

// True if draft has been modified compared to confirmed server settings
export const isDirtySignal = computed(() => {
  const current = settingsSignal.value;
  const draft = draftSettingsSignal.value;
  if (!current || !draft) return false;
  try {
    return JSON.stringify(current) !== JSON.stringify(draft);
  } catch (_) {
    return false;
  }
});

// Update a single field in the draft configuration
export const updateDraftField = (key: string, value: any): void => {
  if (!draftSettingsSignal.value) return;
  draftSettingsSignal.value = {
    ...draftSettingsSignal.value,
    [key]: value,
  };
};

// Revert draft changes back to server state
export const revertDraft = (): void => {
  if (settingsSignal.value) {
    draftSettingsSignal.value = JSON.parse(JSON.stringify(settingsSignal.value));
    saveStatusSignal.value = null;
  }
};

// --- API Calls ---

export const fetchSettings = async (): Promise<void> => {
  loadingSignal.value = true;
  try {
    const res = await ws.request("settings/get", {});
    if (res && res.status === "ok" && res.settings) {
      batch(() => {
        settingsSignal.value = res.settings;
        draftSettingsSignal.value = JSON.parse(JSON.stringify(res.settings));
        resolvedDirSignal.value = res.resolved_download_dir || "";
        diskInfoSignal.value = res.disk || null;
        systemInfoSignal.value = res.system || null;
        applyRuntimeMeta(res);
      });
    }
  } catch (err) {
    console.error("Failed to fetch settings:", err);
  } finally {
    loadingSignal.value = false;
  }
};

export const saveCurrentSettings = async (): Promise<boolean> => {
  const draft = draftSettingsSignal.value;
  if (!draft || savingSignal.value) return false;

  savingSignal.value = true;
  saveStatusSignal.value = null;

  const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(val);
    if (val === "" || val === null || val === undefined || !Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  const payload: AppSettings = {
    ...draft,
    DownloadPath: String(draft.DownloadPath ?? "").trim() || "UploaderPlus",
    UserAgent: String(draft.UserAgent ?? "").trim() || "UploaderPlus/2.0",
    EnableBitTorrent: draft.EnableBitTorrent !== false,
    MaxActiveDownloads: clampInt(draft.MaxActiveDownloads, 1, 50, 5),
    MaxActiveUploads: clampInt(draft.MaxActiveUploads, 1, 30, 5),
    Timeout: clampInt(draft.Timeout, 5, 300, 30),
    ResponseHeaderTimeout: clampInt(draft.ResponseHeaderTimeout, 2, 120, 15),
    IdleConnTimeout: clampInt(draft.IdleConnTimeout, 10, 600, 90),
    TorrentPort: clampInt(draft.TorrentPort, 0, 65535, 0),
  };

  try {
    const res = await ws.request("settings/save", payload);
    if (res && res.status === "ok") {
      batch(() => {
        settingsSignal.value = res.settings;
        draftSettingsSignal.value = JSON.parse(JSON.stringify(res.settings));
        resolvedDirSignal.value = res.resolved_download_dir || resolvedDirSignal.value;
        applyRuntimeMeta(res);
        saveStatusSignal.value = {
          type: "success",
          message: res.message || "Settings saved and applied successfully!",
        };
      });

      // Clear success banner after 4 seconds
      setTimeout(() => {
        if (saveStatusSignal.value?.type === "success") {
          saveStatusSignal.value = null;
        }
      }, 4000);
      return true;
    } else {
      saveStatusSignal.value = {
        type: "error",
        message: res?.message || "Failed to save settings.",
      };
      return false;
    }
  } catch (err: any) {
    saveStatusSignal.value = {
      type: "error",
      message: err?.message || "An unexpected error occurred while saving.",
    };
    return false;
  } finally {
    savingSignal.value = false;
  }
};

const beginRestartReconnectPoll = (prevPid: number | null): void => {
  if (restartPollTimer) {
    clearTimeout(restartPollTimer);
    restartPollTimer = null;
  }
  const startedAt = Date.now();
  let sawDisconnect = false;

  const poll = async () => {
    if (Date.now() - startedAt > 35000) {
      restartingAppSignal.value = false;
      saveStatusSignal.value = {
        type: "error",
        message: "Restart timed out waiting for the app to come back online. Please reload.",
      };
      return;
    }
    try {
      const resp = await fetch("/api/health", { cache: "no-store" });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        const newPid = typeof data?.pid === "number" ? data.pid : null;
        if (sawDisconnect || (prevPid && newPid && newPid !== prevPid)) {
          window.location.reload();
          return;
        }
      } else {
        sawDisconnect = true;
      }
    } catch {
      sawDisconnect = true;
    }
    restartPollTimer = setTimeout(() => {
      void poll();
    }, 750);
  };

  restartPollTimer = setTimeout(() => {
    void poll();
  }, 1200);
};

export const restartApplication = async (opts?: {
  saveFirst?: boolean;
  reason?: string;
}): Promise<void> => {
  if (restartingAppSignal.value) return;

  if (opts?.saveFirst && isDirtySignal.value) {
    const saved = await saveCurrentSettings();
    if (!saved) return;
  }

  restartingAppSignal.value = true;
  const knownPid = serverPidSignal.value;

  try {
    const res = await ws.request("system/restart", {
      reason: opts?.reason || "User initiated restart from Settings",
    });
    if (res && res.status !== "ok") {
      restartingAppSignal.value = false;
      saveStatusSignal.value = {
        type: "error",
        message: res.message || "Failed to restart application.",
      };
      return;
    }
    const respPid = typeof res?.pid === "number" ? res.pid : knownPid;
    beginRestartReconnectPoll(respPid);
  } catch (err: any) {
    // If socket dropped immediately because server already exited for restart, still poll /api/health
    beginRestartReconnectPoll(knownPid);
    if (err?.message && !String(err.message).toLowerCase().includes("close")) {
      console.warn("Restart request notice:", err.message);
    }
  }
};

export const resetToDefaults = async (): Promise<void> => {
  if (savingSignal.value) return;
  savingSignal.value = true;
  saveStatusSignal.value = null;

  try {
    const res = await ws.request("settings/reset", {});
    if (res && res.status === "ok") {
      batch(() => {
        settingsSignal.value = res.settings;
        draftSettingsSignal.value = JSON.parse(JSON.stringify(res.settings));
        resolvedDirSignal.value = res.resolved_download_dir || resolvedDirSignal.value;
        applyRuntimeMeta(res);
        saveStatusSignal.value = {
          type: "success",
          message: "Settings successfully restored to recommended defaults!",
        };
      });

      setTimeout(() => {
        if (saveStatusSignal.value?.type === "success") {
          saveStatusSignal.value = null;
        }
      }, 4000);
    } else {
      saveStatusSignal.value = {
        type: "error",
        message: res?.message || "Failed to reset settings.",
      };
    }
  } catch (err: any) {
    saveStatusSignal.value = {
      type: "error",
      message: err?.message || "Failed to reset settings.",
    };
  } finally {
    savingSignal.value = false;
  }
};

export const triggerTest = async (): Promise<void> => {
  if (testRunningSignal.value) return;
  testRunningSignal.value = true;
  testStartTime = performance.now();
  try {
    const data = await ws.request("settings/test", {});
    const endTime = performance.now();
    const elapsed = testStartTime ? Math.round(endTime - testStartTime) : 0;
    batch(() => {
      latencySignal.value = elapsed;
      testResultSignal.value = data;
      if (data?.status === "ok" && data.system) {
        systemInfoSignal.value = data.system;
      }
      if (data?.status === "ok" && data.disk) {
        diskInfoSignal.value = data.disk;
      }
      testLogsSignal.value = [
        {
          id: Math.random().toString(36).slice(2, 11),
          timestamp: new Date().toLocaleTimeString(),
          status: data?.status || "error",
          latency: elapsed,
          message: data?.message || "Test completed",
        },
        ...testLogsSignal.value,
      ].slice(0, MAX_TEST_LOGS);
    });
  } catch (err: any) {
    const endTime = performance.now();
    const elapsed = testStartTime ? Math.round(endTime - testStartTime) : 0;
    testLogsSignal.value = [
      {
        id: Math.random().toString(36).slice(2, 11),
        timestamp: new Date().toLocaleTimeString(),
        status: "error",
        latency: elapsed,
        message: err?.message || "Connection test failed",
      },
      ...testLogsSignal.value,
    ].slice(0, MAX_TEST_LOGS);
  } finally {
    testRunningSignal.value = false;
  }
};

export const clearTestLogs = (): void => {
  testLogsSignal.value = [];
};

export const fetchAutostartStatus = async (): Promise<void> => {
  try {
    const res = await ws.request("system/autostart-status", {});
    if (res && res.status === "ok" && res.autostart) {
      autostartSignal.value = res.autostart;
    }
  } catch (err) {
    console.error("Failed to fetch autostart status:", err);
  }
};

export const updateAutostart = async ({
  enabled,
  mode,
  minimized,
  host,
  port,
}: {
  enabled: boolean;
  mode: string;
  minimized: boolean;
  host: string;
  port: number;
}): Promise<void> => {
  if (autostartSavingSignal.value) return;
  autostartSavingSignal.value = true;
  autostartFeedbackSignal.value = null;
  try {
    const res = await ws.request("system/autostart-set", {
      enabled: Boolean(enabled),
      mode,
      minimized: Boolean(minimized),
      host,
      port,
    });
    if (res && res.status === "ok" && res.autostart) {
      batch(() => {
        autostartSignal.value = res.autostart;
        autostartFeedbackSignal.value = {
          type: "success",
          message:
            res.message || (res.autostart.enabled ? "Autorun enabled." : "Autorun disabled."),
        };
      });
      setTimeout(() => {
        if (autostartFeedbackSignal.value?.type === "success") {
          autostartFeedbackSignal.value = null;
        }
      }, 4000);
    } else {
      autostartFeedbackSignal.value = {
        type: "error",
        message: res?.message || "Failed to update PC startup configuration.",
      };
    }
  } catch (err: any) {
    autostartFeedbackSignal.value = {
      type: "error",
      message: err?.message || "Failed to update PC startup configuration.",
    };
  } finally {
    autostartSavingSignal.value = false;
  }
};

// --- WebSocket Listeners ---

let isWsInitialized = false;

export const initWebSocketListeners = (): (() => void) | undefined => {
  if (isWsInitialized) return undefined;
  isWsInitialized = true;

  if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
    wsStateSignal.value = "connected";
  }

  const onOpen = () => {
    wsStateSignal.value = "connected";
    void fetchSettings();
    void fetchAutostartStatus();
  };

  const onClose = () => {
    wsStateSignal.value = "disconnected";
  };

  const onError = () => {
    wsStateSignal.value = "disconnected";
  };

  const onSettingsUpdated = (data: any) => {
    if (data && data.settings) {
      const wasDirty = isDirtySignal.value;
      batch(() => {
        settingsSignal.value = data.settings;
        // Only override draft if not currently modified by user
        if (!wasDirty) {
          draftSettingsSignal.value = JSON.parse(JSON.stringify(data.settings));
        }
        if (data.resolved_download_dir) {
          resolvedDirSignal.value = data.resolved_download_dir;
        }
        applyRuntimeMeta(data);
      });
    }
  };

  const onAutostartUpdated = (data: any) => {
    if (data && data.autostart) {
      autostartSignal.value = data.autostart;
    }
  };

  const onSystemRestarting = (data: any) => {
    restartingAppSignal.value = true;
    const pid = typeof data?.pid === "number" ? data.pid : serverPidSignal.value;
    beginRestartReconnectPoll(pid);
  };

  ws.on("ws/open", onOpen);
  ws.on("ws/close", onClose);
  ws.on("ws/error", onError);
  ws.on("settings/updated", onSettingsUpdated);
  ws.on("system/autostart-updated", onAutostartUpdated);
  ws.on("system/restarting", onSystemRestarting);

  void fetchSettings();
  void fetchAutostartStatus();

  return () => {
    ws.off("ws/open", onOpen);
    ws.off("ws/close", onClose);
    ws.off("ws/error", onError);
    ws.off("settings/updated", onSettingsUpdated);
    ws.off("system/autostart-updated", onAutostartUpdated);
    ws.off("system/restarting", onSystemRestarting);
    if (restartPollTimer) {
      clearTimeout(restartPollTimer);
      restartPollTimer = null;
    }
    isWsInitialized = false;
  };
};
