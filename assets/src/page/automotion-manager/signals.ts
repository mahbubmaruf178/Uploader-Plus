/**
 * State management and WebSocket synchronization for the AutoMotion automation engine.
 */

import { signal, computed, batch } from "@/lib/signal";
import { showConfirm } from "@/lib/dialog";
import ws from "@/lib/ws";
import type { AutoMotionConfig, AutoMotionTarget, UploadTask } from "@/types/app";
import { getAvailableHosts, DEFAULT_EXTS, normalizeExts, getDefaultAccountForHost, type AvailableHost } from "./helpers";

const MAX_AUTOMOTION_TASKS = 500;

const isActiveAutoTaskStatus = (status?: string): boolean =>
  status === "UPLOADING" || status === "QUEUED" || status === "PAUSED";

const capAutoTaskList = (tasks: UploadTask[], max = MAX_AUTOMOTION_TASKS): UploadTask[] => {
  if (tasks.length <= max) return tasks;
  const active: UploadTask[] = [];
  const finished: UploadTask[] = [];
  for (const t of tasks) {
    if (isActiveAutoTaskStatus(t.status)) {
      active.push(t);
    } else {
      finished.push(t);
    }
  }
  const remainingSlots = Math.max(0, max - active.length);
  if (remainingSlots === 0) {
    return active;
  }
  return [...active, ...finished.slice(0, remainingSlots)];
};

export interface AutoMotionToast {
  message: string;
  type: string;
}

export interface AutoMotionTaskDraft {
  id?: string;
  file_path: string;
  host: string;
  account_title: string;
  folder_id: string;
}

// --- State Signals ---
export const configSignal = signal<AutoMotionConfig>({
  targets: [],
});
export const accountsSignal = signal<Array<Record<string, any>>>([]);
export const loadingSignal = signal<boolean>(true);
export const savingSignal = signal<boolean>(false);
export const toastSignal = signal<AutoMotionToast | null>(null);

// Realtime tasks & history
export const tasksSignal = signal<UploadTask[]>([]);

// Manual trigger input
export const manualPathSignal = signal<string>("");
export const triggeringSignal = signal<boolean>(false);

// Per-target extension inputs
export const editTargetNewExtSignal = signal<string>("");
export const newTargetNewExtSignal = signal<string>("");

// Target host inline editing & add form state
export const editingTargetIdxSignal = signal<number | null>(null);
export const editingTargetDraftSignal = signal<AutoMotionTarget | null>(null);
export const showAddTargetFormSignal = signal<boolean>(false);
export const newTargetDraftSignal = signal<AutoMotionTarget>({
  enabled: true,
  host: "doodstream",
  account_title: "doodstream upload",
  folder_id: "",
  extensions: [...DEFAULT_EXTS],
  rotate_accounts: false,
  fallback_host: "",
  fallback_account_title: "",
  fallback_folder_id: "",
});

// Queue/History task Add & Edit state
export const showAddTaskFormSignal = signal<boolean>(false);
export const newTaskDraftSignal = signal<AutoMotionTaskDraft>({
  file_path: "",
  host: "doodstream",
  account_title: "doodstream upload",
  folder_id: "",
});
export const editingTaskIdSignal = signal<string | null>(null);
export const editingTaskDraftSignal = signal<AutoMotionTaskDraft | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export const showToast = (message: string, type = "success"): void => {
  if (type === "info") return; // Don't toast notification for info
  if (toastTimer) clearTimeout(toastTimer);
  toastSignal.value = { message, type };
  toastTimer = setTimeout(() => {
    toastTimer = null;
    toastSignal.value = null;
  }, 4000);
};

// --- Computed Values ---
export const anyTargetEnabledComputed = computed(() => {
  return (configSignal.value.targets || []).some((t) => t.enabled !== false);
});

export const allTargetsEnabledComputed = computed(() => {
  const targets = configSignal.value.targets || [];
  return targets.length > 0 && targets.every((t) => t.enabled !== false);
});

export const allUniqueExtsComputed = computed(() => {
  return Array.from(
    new Set(
      (configSignal.value.targets || [])
        .filter((t) => t.enabled !== false)
        .flatMap((t) => t.extensions || DEFAULT_EXTS)
    )
  );
});

// Only hosts that have at least one configured account in Host Manager
export const configuredHostsComputed = computed<AvailableHost[]>(() => {
  const accounts = accountsSignal.value || [];
  const configuredIds = new Set(
    accounts
      .map((a) => String(a?.host || "").trim().toLowerCase())
      .filter(Boolean)
  );
  return getAvailableHosts().filter((h) => configuredIds.has(h.id));
});

export const taskMetricsComputed = computed(() => {
  const tasks = tasksSignal.value;
  let uploadingCount = 0;
  let completedCount = 0;
  let failedCount = 0;
  for (const t of tasks) {
    if (t.status === "UPLOADING") uploadingCount++;
    else if (t.status === "COMPLETED") completedCount++;
    else if (t.status === "FAILED") failedCount++;
  }
  return {
    uploadingCount,
    completedCount,
    failedCount,
  };
});

// Helper to normalize incoming config (preserves rules for currently unconfigured hosts so nothing is silently dropped)
export const normalizeIncomingConfig = (
  cfg: Record<string, any> | null | undefined,
  accList: Array<Record<string, any>> = accountsSignal.value
): void => {
  if (!cfg) return;

  let rawTargets: Array<Record<string, any>> = [];
  if (Array.isArray(cfg.targets)) {
    rawTargets = cfg.targets;
  } else if (cfg.host && String(cfg.host).trim()) {
    rawTargets = [
      {
        enabled: cfg.enabled !== false,
        host: cfg.host,
        account_title: cfg.account_title || "",
        folder_id: cfg.folder_id || "",
        extensions: cfg.extensions || [...DEFAULT_EXTS],
      },
    ];
  }

  const targets: AutoMotionTarget[] = rawTargets
    .filter((t) => {
      const h = String(t?.host || "").trim().toLowerCase();
      return Boolean(h);
    })
    .map((t) => {
      const h = String(t.host || "").trim().toLowerCase();
      return {
        enabled: t.enabled !== false,
        host: h,
        account_title: t.account_title || getDefaultAccountForHost(h, accList),
        folder_id: t.folder_id || "",
        extensions: normalizeExts(t.extensions || cfg.extensions),
        rotate_accounts: Boolean(t.rotate_accounts),
        fallback_host: String(t.fallback_host || "").trim().toLowerCase(),
        fallback_account_title: String(t.fallback_account_title || "").trim(),
        fallback_folder_id: String(t.fallback_folder_id || "").trim(),
      };
    });
  configSignal.value = { targets };
};

// --- Actions ---

export const fetchAll = (): void => {
  loadingSignal.value = true;
  ws.send("automotion/get-config", {});
  ws.send("automotion/history", {});
};

export const persistConfigPayload = async (
  nextCfg: AutoMotionConfig,
  rollbackCfg?: AutoMotionConfig
): Promise<void> => {
  const activeTargets = (nextCfg.targets || []).filter((t) => t && t.host);
  savingSignal.value = true;
  try {
    const res = await ws.request("automotion/save-config", {
      enabled: activeTargets.some((t) => t.enabled !== false),
      targets: activeTargets,
    });
    if (res && res.status === "ok") {
      showToast("AutoMotion configuration updated successfully!");
      if (res.config) normalizeIncomingConfig(res.config);
    } else {
      if (rollbackCfg) configSignal.value = rollbackCfg;
      showToast(res?.message || "Failed to save configuration", "error");
    }
  } catch (err: any) {
    if (rollbackCfg) configSignal.value = rollbackCfg;
    showToast(err?.message || "Failed to save configuration", "error");
  } finally {
    savingSignal.value = false;
  }
};

export const handleSave = async (e?: Event): Promise<void> => {
  e?.preventDefault?.();
  await persistConfigPayload(configSignal.value);
};

export const setTargets = (nextTargets: AutoMotionTarget[], autoPersist = false): void => {
  const prevCfg = configSignal.value;
  const safeTargets: AutoMotionTarget[] = (nextTargets || [])
    .filter((t) => t && String(t.host || "").trim() !== "")
    .map((t) => {
      const h = String(t.host).trim().toLowerCase();
      return {
        enabled: t.enabled !== false,
        host: h,
        account_title: t.account_title || getDefaultAccountForHost(h, accountsSignal.value),
        folder_id: t.folder_id || "",
        extensions: normalizeExts(t.extensions),
        rotate_accounts: Boolean(t.rotate_accounts),
        fallback_host: String(t.fallback_host || "").trim().toLowerCase(),
        fallback_account_title: String(t.fallback_account_title || "").trim(),
        fallback_folder_id: String(t.fallback_folder_id || "").trim(),
      };
    });
  const nextCfg: AutoMotionConfig = { targets: safeTargets };
  configSignal.value = nextCfg;
  if (autoPersist) void persistConfigPayload(nextCfg, prevCfg);
};

export const isHostSelected = (hostName: string): boolean =>
  (configSignal.value.targets || []).some(
    (t) => t.enabled !== false && t.host?.toLowerCase() === hostName.toLowerCase()
  );

export const toggleAllTargets = (enableAll: boolean): void => {
  const updated = (configSignal.value.targets || []).map((t) => ({ ...t, enabled: enableAll }));
  setTargets(updated, true);
};

export const updateTarget = (
  idx: number,
  patch: Partial<AutoMotionTarget>,
  autoPersist = false
): void => {
  const updated = (configSignal.value.targets || []).map((t, i) =>
    i === idx ? { ...t, ...patch } : t
  );
  setTargets(updated, autoPersist);
};

export const startEditTarget = (idx: number): void => {
  const t = configSignal.value.targets[idx];
  if (!t) return;
  batch(() => {
    editingTargetIdxSignal.value = idx;
    editTargetNewExtSignal.value = "";
    editingTargetDraftSignal.value = {
      enabled: t.enabled !== false,
      host: t.host || "doodstream",
      account_title: t.account_title || getDefaultAccountForHost(t.host, accountsSignal.value),
      folder_id: t.folder_id || "",
      extensions: normalizeExts(t.extensions),
      rotate_accounts: Boolean(t.rotate_accounts),
      fallback_host: t.fallback_host || "",
      fallback_account_title: t.fallback_account_title || "",
      fallback_folder_id: t.fallback_folder_id || "",
    };
  });
};

const mergePendingExts = (existing: string[] | undefined, pendingRaw: string): string[] => {
  const base = normalizeExts(existing);
  const extras = String(pendingRaw || "")
    .split(/[,\s]+/)
    .map((s) => s.trim().toLowerCase().replace(/^\./, ""))
    .filter(Boolean);
  if (extras.length === 0) return base;
  return normalizeExts([...base, ...extras]);
};

export const saveEditTarget = (idx: number): void => {
  const draft = editingTargetDraftSignal.value;
  if (!draft) return;
  const mergedExts = mergePendingExts(draft.extensions, editTargetNewExtSignal.value);
  updateTarget(
    idx,
    {
      ...draft,
      extensions: mergedExts,
    },
    true
  );
  batch(() => {
    editingTargetIdxSignal.value = null;
    editingTargetDraftSignal.value = null;
    editTargetNewExtSignal.value = "";
  });
};

export const cancelEditTarget = (): void => {
  batch(() => {
    editingTargetIdxSignal.value = null;
    editingTargetDraftSignal.value = null;
    editTargetNewExtSignal.value = "";
  });
};

export const openAddTargetForm = (): void => {
  const configuredHosts = configuredHostsComputed.value;
  if (configuredHosts.length === 0) {
    showToast("No hosts configured yet. Add an account in Host Manager first.", "error");
    return;
  }
  const firstUnused = configuredHosts.find((h) => !isHostSelected(h.id));
  const defaultNextHost = (firstUnused || configuredHosts[0]).id;
  batch(() => {
    newTargetNewExtSignal.value = "";
    newTargetDraftSignal.value = {
      enabled: true,
      host: defaultNextHost,
      account_title: getDefaultAccountForHost(defaultNextHost, accountsSignal.value),
      folder_id: "",
      extensions: [...DEFAULT_EXTS],
      rotate_accounts: false,
      fallback_host: "",
      fallback_account_title: "",
      fallback_folder_id: "",
    };
    showAddTargetFormSignal.value = true;
  });
};

export const submitAddTargetForm = (): void => {
  const current = configSignal.value.targets || [];
  const draft = newTargetDraftSignal.value;
  const h = (draft.host || "doodstream").toLowerCase();
  const acc = draft.account_title || getDefaultAccountForHost(h, accountsSignal.value);
  const mergedExts = mergePendingExts(draft.extensions, newTargetNewExtSignal.value);
  setTargets(
    [
      ...current,
      {
        enabled: draft.enabled !== false,
        host: h,
        account_title: acc,
        folder_id: (draft.folder_id || "").trim(),
        extensions: mergedExts,
        rotate_accounts: Boolean(draft.rotate_accounts),
        fallback_host: (draft.fallback_host || "").trim().toLowerCase(),
        fallback_account_title: (draft.fallback_account_title || "").trim(),
        fallback_folder_id: (draft.fallback_folder_id || "").trim(),
      },
    ],
    true
  );
  batch(() => {
    showAddTargetFormSignal.value = false;
    newTargetNewExtSignal.value = "";
  });
};

export const removeTargetRow = async (idx: number): Promise<void> => {
  const snapshot = configSignal.value.targets || [];
  const target = snapshot[idx];
  if (!target) return;

  const ok = await showConfirm({
    title: "Delete Target Rule",
    message: `Are you sure you want to delete target rule #${idx + 1} (${target.host}${
      target.account_title ? ` — ${target.account_title}` : ""
    })?`,
    confirmText: "Delete Rule",
    variant: "danger",
  });
  if (!ok) return;

  const current = configSignal.value.targets || [];
  if (!current[idx]) return;

  const editIdx = editingTargetIdxSignal.value;
  if (editIdx === idx) {
    cancelEditTarget();
  } else if (editIdx !== null && editIdx > idx) {
    editingTargetIdxSignal.value = editIdx - 1;
  }

  setTargets(
    current.filter((_, i) => i !== idx),
    true
  );
};

export const handleAddTaskSubmit = (): void => {
  const draft = newTaskDraftSignal.value;
  if (!draft.file_path.trim()) {
    showToast("Please enter a file path for the new task", "error");
    return;
  }
  ws.send("automotion/add-task", {
    file_path: draft.file_path.trim(),
    host: draft.host,
    account_title: draft.account_title || getDefaultAccountForHost(draft.host, accountsSignal.value),
    folder_id: draft.folder_id.trim(),
  });
  batch(() => {
    showAddTaskFormSignal.value = false;
    newTaskDraftSignal.value = {
      file_path: "",
      host: "doodstream",
      account_title: getDefaultAccountForHost("doodstream", accountsSignal.value),
      folder_id: "",
    };
  });
};

export const startEditTask = (task: UploadTask): void => {
  batch(() => {
    editingTaskIdSignal.value = task.id;
    editingTaskDraftSignal.value = {
      id: task.id,
      file_path: task.file_path || "",
      host: task.host || "doodstream",
      account_title:
        task.account_title || getDefaultAccountForHost(task.host || "doodstream", accountsSignal.value),
      folder_id: task.folder_id || "",
    };
  });
};

export const saveEditTask = (restart = false): void => {
  const draft = editingTaskDraftSignal.value;
  if (!draft) return;
  ws.send("automotion/update-task", {
    ...draft,
    restart,
  });
  batch(() => {
    editingTaskIdSignal.value = null;
    editingTaskDraftSignal.value = null;
  });
};

export const deleteTaskItem = (id: string): void => {
  ws.send("automotion/delete-task", { id });
  tasksSignal.value = tasksSignal.value.filter((t) => t.id !== id);
};

export const triggerManual = async (): Promise<void> => {
  const path = manualPathSignal.value.trim();
  if (!path) {
    showToast("Please enter a file path to trigger", "error");
    return;
  }
  triggeringSignal.value = true;
  try {
    const res = await ws.request("automotion/trigger", {
      file_path: path,
      targets: configSignal.value.targets,
    });
    if (res && res.status === "ok") {
      showToast(`Triggered auto-upload for ${res.queued_count} matching file(s)!`);
      ws.send("automotion/history", {});
    } else {
      showToast(res?.message || "Failed to trigger auto-upload", "error");
    }
  } catch (err: any) {
    showToast(err?.message || "Failed to trigger auto-upload", "error");
  } finally {
    triggeringSignal.value = false;
  }
};

export const clearHistory = (): void => {
  ws.send("automotion/clear-history", {});
  tasksSignal.value = tasksSignal.value.filter(
    (t) => t.status === "UPLOADING" || t.status === "QUEUED"
  );
  showToast("History cleared");
};

// --- WebSocket Event Wire-up ---
export const initWebSocketListeners = (): (() => void) => {
  const handleConfigResp = (res: any) => {
    loadingSignal.value = false;
    if (res && res.status === "ok") {
      const nextAccounts = Array.isArray(res.accounts) ? res.accounts : accountsSignal.value;
      if (res.accounts) accountsSignal.value = res.accounts;
      if (res.config) normalizeIncomingConfig(res.config, nextAccounts);
    }
  };

  const handleHistoryResp = (res: any) => {
    if (res && res.status === "ok" && Array.isArray(res.tasks)) {
      tasksSignal.value = capAutoTaskList(res.tasks);
    }
  };

  const handleTaskCrudResp = (res: any) => {
    if (res && res.status === "ok") {
      if (Array.isArray(res.tasks)) {
        tasksSignal.value = capAutoTaskList(res.tasks);
      }
      if (res.message) showToast(res.message);
    } else {
      showToast(res?.message || "Task action failed", "error");
    }
  };

  const handleTaskUpdate = (payload: any) => {
    const task = payload?.data || payload;
    if (!task || !task.id) return;
    const prev = tasksSignal.value;
    const idx = prev.findIndex((t) => t.id === task.id);
    if (idx >= 0) {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], ...task };
      tasksSignal.value = capAutoTaskList(updated);
    } else {
      tasksSignal.value = capAutoTaskList([task, ...prev]);
    }
  };

  ws.on("automotion/get-config", handleConfigResp);
  ws.on("automotion/history", handleHistoryResp);
  ws.on("automotion/delete-task", handleTaskCrudResp);
  ws.on("automotion/pause-task", handleTaskCrudResp);
  ws.on("automotion/update-task", handleTaskCrudResp);
  ws.on("automotion/add-task", handleTaskCrudResp);
  ws.on("automotion/task-queued", handleTaskUpdate);
  ws.on("automotion/task-started", handleTaskUpdate);
  ws.on("automotion/task-progress", handleTaskUpdate);
  ws.on("automotion/task-paused", handleTaskUpdate);
  ws.on("automotion/task-completed", handleTaskUpdate);
  ws.on("automotion/task-failed", handleTaskUpdate);

  ws.subscribe("automotion");
  fetchAll();

  return () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    ws.unsubscribe("automotion");
    ws.off("automotion/get-config", handleConfigResp);
    ws.off("automotion/history", handleHistoryResp);
    ws.off("automotion/delete-task", handleTaskCrudResp);
    ws.off("automotion/pause-task", handleTaskCrudResp);
    ws.off("automotion/update-task", handleTaskCrudResp);
    ws.off("automotion/add-task", handleTaskCrudResp);
    ws.off("automotion/task-queued", handleTaskUpdate);
    ws.off("automotion/task-started", handleTaskUpdate);
    ws.off("automotion/task-progress", handleTaskUpdate);
    ws.off("automotion/task-paused", handleTaskUpdate);
    ws.off("automotion/task-completed", handleTaskUpdate);
    ws.off("automotion/task-failed", handleTaskUpdate);
  };
};
