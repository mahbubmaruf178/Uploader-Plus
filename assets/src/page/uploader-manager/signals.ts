import { signal, computed, batch } from "@/lib/signal";
import ws from "@/lib/ws";
import type { FileEntry, UploadTask } from "@/types/app";
import { compareUploadTasksLIFO } from "./helpers";

export interface UploadMetrics {
  total: number;
  uploadingCount: number;
  queuedCount: number;
  pausedCount: number;
  completedCount: number;
  failedCount: number;
}

export interface UploadContextMenuState {
  x: number;
  y: number;
  task: UploadTask;
}

export interface UploadToastState {
  message: string;
  type: "success" | "error" | "info";
}

export interface LinkHealthResult {
  task_id?: string;
  url: string;
  status: "alive" | "dead" | "unknown";
  http_status?: number;
  reason?: string;
  checked_at?: string;
}

// --- State Signals ---
export const autoTasksSignal = signal<UploadTask[]>([]);
export const hostUploadsSignal = signal<UploadTask[]>([]);
export const linkHealthMapSignal = signal<Record<string, LinkHealthResult>>({});
export const checkingLinksSignal = signal<boolean>(false);
export const localFilesSignal = signal<FileEntry[]>([]);
export const selectedTaskIdSignal = signal<string | null>(null);
export const serverMetricsSignal = signal<UploadMetrics | null>(null);

// Filters and Sort
export const statusFilterSignal = signal<string>("UPLOADING"); // ALL, UPLOADING, PAUSED, COMPLETED, FAILED
export const sortBySignal = signal<string>("newest"); // newest, oldest, name, size, progress, speed
export const searchQuerySignal = signal<string>("");

// Modal & Context Menu
export const contextMenuSignal = signal<UploadContextMenuState | null>(null);
export const showAddModalSignal = signal<boolean>(false);
export const uploadModeSignal = signal<"local" | "url">("local");
export const directUrlSignal = signal<string>("");
export const directFileNameSignal = signal<string>("");
export const targetAccountTitleSignal = signal<string>("");
export const targetFolderIdSignal = signal<string>("");
export const selectedHostFileSignal = signal<string>("");
export const targetHostProviderSignal = signal<string>("streamtape");

// Status / Feedback
export const loadingSignal = signal<boolean>(false);
export const errorSignal = signal<string | null>(null);
export const toastSignal = signal<UploadToastState | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Triggers a toast notification banner.
 */
export const showToast = (message: string, type: "success" | "error" | "info" = "success"): void => {
  if (type === "info") return; // Suppress toast notifications for info
  if (toastTimer) clearTimeout(toastTimer);
  toastSignal.value = { message, type };
  toastTimer = setTimeout(() => {
    toastSignal.value = null;
  }, 3500);
};

// --- Computed Values ---

// Unified list of all uploads (AutoMotion + Manual Host Uploads), ordered Last-In-First-Out
export const allUploadsComputed = computed<UploadTask[]>(() => {
  const autoTasks = autoTasksSignal.value;
  const hostUploads = hostUploadsSignal.value;

  const normalizedAuto: UploadTask[] = autoTasks.map((t) => {
    const total = t.total || t.file_size || 0;
    const uploaded = t.uploaded || (t.status === "COMPLETED" ? total : 0);
    const speedBps = Number(t.speed) || 0;
    const remainingBytes = Math.max(0, total - uploaded);
    const etaSec = speedBps > 0 && remainingBytes > 0 ? remainingBytes / speedBps : null;
    const pct = t.status === "COMPLETED" ? 100 : t.percent || 0;

    return {
      id: t.id,
      source: "AUTO",
      name: t.file_name || (t.file_path ? t.file_path.split(/[/\\]/).pop() : "Video File"),
      filePath: t.file_path || "",
      hostname: t.host || "streamtape",
      accountTitle: t.account_title || "",
      folderId: t.folder_id || "",
      status: t.status || "QUEUED",
      progress: pct / 100,
      percent: pct,
      uploaded,
      total,
      size: t.file_size || total,
      speed: speedBps,
      eta: etaSec,
      resultUrl: t.video_url || "",
      error: t.error || "",
      createdAt: t.created_at,
    };
  });

  const seenIds = new Set<string>();
  const seenFilesAndHosts = new Set<string>();
  const merged: UploadTask[] = [];

  // AutoMotion tasks first (canonical for AUTO)
  for (const task of normalizedAuto) {
    if (!task || !task.id || seenIds.has(task.id)) continue;
    seenIds.add(task.id);
    const fileHostKey = `${task.filePath}::${task.hostname}::${task.accountTitle || ""}`;
    seenFilesAndHosts.add(fileHostKey);
    merged.push(task);
  }

  // Manual & copy host uploads
  for (const task of hostUploads) {
    if (!task || !task.id) continue;
    if (seenIds.has(task.id)) continue;
    if (String(task.id).startsWith("auto_")) continue;
    const fileHostKey = `${task.filePath}::${task.hostname}::${task.accountTitle || ""}`;
    if (seenFilesAndHosts.has(fileHostKey) && (task.status === "UPLOADING" || task.status === "QUEUED")) {
      continue;
    }
    seenIds.add(task.id);
    merged.push(task);
  }

  return merged.sort(compareUploadTasksLIFO);
});

// Filtered and sorted uploads
export const filteredUploadsComputed = computed<UploadTask[]>(() => {
  const all = allUploadsComputed.value;
  const statusFilter = statusFilterSignal.value;
  const searchQuery = searchQuerySignal.value;
  const sortBy = sortBySignal.value;

  const list = all.filter((task) => {
    if (statusFilter !== "ALL") {
      if (statusFilter === "PAUSED") {
        if (task.status !== "PAUSED" && task.status !== "CANCELLED") return false;
      } else if (task.status !== statusFilter) {
        return false;
      }
    }
    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase();
      const matchName = task.name?.toLowerCase().includes(q);
      const matchPath = task.filePath?.toLowerCase().includes(q);
      const matchHost = task.hostname?.toLowerCase().includes(q);
      const matchTitle = task.accountTitle?.toLowerCase().includes(q);
      return Boolean(matchName || matchPath || matchHost || matchTitle);
    }
    return true;
  });

  return [...list].sort((a, b) => {
    if (sortBy === "oldest") return -compareUploadTasksLIFO(a, b);
    if (sortBy === "name") return (a.name || "").localeCompare(b.name || "");
    if (sortBy === "size") return (b.size || b.total || 0) - (a.size || a.total || 0);
    if (sortBy === "progress") return (b.progress || 0) - (a.progress || 0);
    if (sortBy === "speed") return (b.speed || 0) - (a.speed || 0);
    return compareUploadTasksLIFO(a, b);
  });
});

// Aggregate counter metrics
export const metricsComputed = computed<UploadMetrics>(() => {
  if (serverMetricsSignal.value) {
    return serverMetricsSignal.value;
  }
  const all = allUploadsComputed.value;
  let uploadingCount = 0;
  let queuedCount = 0;
  let pausedCount = 0;
  let completedCount = 0;
  let failedCount = 0;

  for (const t of all) {
    if (t.status === "UPLOADING") uploadingCount++;
    else if (t.status === "QUEUED") queuedCount++;
    else if (t.status === "PAUSED" || t.status === "CANCELLED") pausedCount++;
    else if (t.status === "COMPLETED") completedCount++;
    else if (t.status === "FAILED") failedCount++;
  }

  return {
    total: all.length,
    uploadingCount,
    queuedCount,
    pausedCount,
    completedCount,
    failedCount,
  };
});

// Currently selected task details
export const selectedTaskComputed = computed<UploadTask | null>(() => {
  const selectedId = selectedTaskIdSignal.value;
  if (!selectedId) return null;
  return allUploadsComputed.value.find((u) => u.id === selectedId) || null;
});

// --- Action Functions ---

export const fetchLocalFiles = async (): Promise<void> => {
  try {
    ws.send("host/local-files", {});
  } catch (e) {
    console.error("Failed to fetch local files:", e);
  }
};

export const refreshAllUploads = (status?: string): void => {
  const effectiveStatus = typeof status === "string" && status ? status : statusFilterSignal.value;
  ws.send("upload/list", { status: effectiveStatus });
};

export const handleClearFinished = (): void => {
  ws.send("automotion/clear-history", {});
  ws.send("host/upload-clear", {});
  batch(() => {
    autoTasksSignal.value = autoTasksSignal.value.filter(
      (t) => t.status === "UPLOADING" || t.status === "QUEUED" || t.status === "PAUSED"
    );
    hostUploadsSignal.value = hostUploadsSignal.value.filter(
      (t) => t.status === "UPLOADING" || t.status === "QUEUED" || t.status === "PAUSED"
    );
  });
  showToast("Finished uploads cleared");
};

export const handleCancelUpload = (task?: UploadTask | null): void => {
  if (!task) return;
  if (task.source === "AUTO") {
    ws.send("automotion/pause-task", { id: task.id });
  } else {
    ws.send("host/upload-cancel", { upload_id: task.id });
  }
  showToast("Upload paused/cancelled", "info");
};

export const handleRetryUpload = (task?: UploadTask | null): void => {
  if (!task) return;
  if (task.source === "AUTO") {
    ws.send("automotion/task-retry", {
      id: task.id,
      account_title: task.accountTitle || "",
      folder_id: task.folderId || "",
      restart: true,
    });
    showToast("Retrying upload task...");
    return;
  }
  const fp = (task.filePath || "").trim();
  const targetHost = task.hostname || "streamtape";
  if (fp.startsWith("http://") || fp.startsWith("https://")) {
    void ws.request("host/url-upload", {
      source_url: fp,
      hostname: targetHost,
      title: task.accountTitle || "",
      folder_id: task.folderId || "",
      file_name: task.name || "",
    });
    showToast(`Re-streaming URL to ${targetHost.toUpperCase()}...`);
  } else if (fp && !fp.startsWith("[")) {
    ws.send("host/upload", {
      upload_id: `reup_${Date.now()}_${task.name || "file"}`,
      hostname: targetHost,
      title: task.accountTitle || "",
      folder_id: task.folderId || "",
      file_path: fp,
    });
    showToast(`Re-uploading "${task.name}" to ${targetHost.toUpperCase()}...`);
  } else {
    showToast("Cannot auto re-upload: original local file path unavailable", "error");
  }
};

export const handleCheckLinksBatch = async (tasks?: UploadTask[]): Promise<void> => {
  const candidates = (tasks || allUploadsComputed.value)
    .filter((t) => t.resultUrl && /^https?:\/\//i.test(t.resultUrl))
    .slice(0, 30);

  if (candidates.length === 0) {
    showToast("No uploaded links available to check", "error");
    return;
  }

  checkingLinksSignal.value = true;
  try {
    const res = await ws.request("upload/check-links-batch", {
      items: candidates.map((t) => ({ task_id: t.id, url: t.resultUrl })),
    });
    if (res?.status === "ok" && Array.isArray(res.results)) {
      const next = { ...linkHealthMapSignal.value };
      let alive = 0;
      let dead = 0;
      for (const item of res.results as LinkHealthResult[]) {
        if (item.task_id) {
          next[item.task_id] = item;
        }
        if (item.status === "alive") alive++;
        else if (item.status === "dead") dead++;
      }
      linkHealthMapSignal.value = next;
      showToast(
        `Link check complete: ${alive} alive, ${dead} dead`,
        dead > 0 ? "error" : "success"
      );
    } else {
      showToast(res?.message || "Failed to check link health", "error");
    }
  } catch (err: any) {
    showToast(err?.message || "Failed to check link health", "error");
  } finally {
    checkingLinksSignal.value = false;
  }
};

export const handleDeleteUpload = (task?: UploadTask | null): void => {
  if (!task) return;
  if (task.source === "AUTO") {
    ws.send("automotion/task-delete", { id: task.id });
    autoTasksSignal.value = autoTasksSignal.value.filter((t) => t.id !== task.id);
  } else {
    ws.send("host/upload-delete", { upload_id: task.id });
    hostUploadsSignal.value = hostUploadsSignal.value.filter((u) => u.id !== task.id);
  }
  if (selectedTaskIdSignal.value === task.id) {
    selectedTaskIdSignal.value = null;
  }
  showToast("Upload task removed");
};

export const handleStartUpload = async (): Promise<void> => {
  const filePath = selectedHostFileSignal.value;
  const targetHost = targetHostProviderSignal.value;

  if (!filePath) {
    errorSignal.value = "Please select a file to upload";
    return;
  }

  loadingSignal.value = true;
  errorSignal.value = null;

  try {
    const uploadId = `up_${Date.now()}_${filePath.split(/[/\\]/).pop()}`;
    const name = filePath.split(/[/\\]/).pop();

    hostUploadsSignal.value = [
      {
        id: uploadId,
        source: "MANUAL",
        name,
        filePath,
        hostname: targetHost,
        status: "UPLOADING",
        progress: 0,
        percent: 0,
        uploaded: 0,
        total: 0,
        size: 0,
        speed: 0,
        eta: null,
        createdAt: new Date().toISOString(),
      },
      ...hostUploadsSignal.value,
    ];

    ws.send("host/upload", {
      upload_id: uploadId,
      hostname: targetHost,
      file_path: filePath,
    });

    showAddModalSignal.value = false;
    showToast(`Host upload to ${targetHost.toUpperCase()} initiated!`);
  } catch (err: any) {
    errorSignal.value = err?.message || "Failed to submit upload task";
  } finally {
    loadingSignal.value = false;
  }
};

export const handleStartURLUpload = async (): Promise<void> => {
  const sourceUrl = directUrlSignal.value.trim();
  const targetHost = targetHostProviderSignal.value;
  const customFileName = directFileNameSignal.value.trim();
  const accountTitle = targetAccountTitleSignal.value.trim();
  const folderId = targetFolderIdSignal.value.trim();

  if (!sourceUrl || (!sourceUrl.startsWith("http://") && !sourceUrl.startsWith("https://"))) {
    errorSignal.value = "Please enter a valid http:// or https:// URL";
    return;
  }

  loadingSignal.value = true;
  errorSignal.value = null;

  try {
    const res = await ws.request("host/url-upload", {
      source_url: sourceUrl,
      hostname: targetHost,
      title: accountTitle,
      folder_id: folderId,
      file_name: customFileName,
    });
    if (res?.status !== "ok") {
      errorSignal.value = res?.message || "Failed to start URL stream upload";
      return;
    }

    directUrlSignal.value = "";
    directFileNameSignal.value = "";
    showAddModalSignal.value = false;
    showToast(
      res.zero_disk
        ? `Zero-disk stream to ${targetHost.toUpperCase()} started!`
        : `Direct URL upload to ${targetHost.toUpperCase()} started!`
    );
  } catch (err: any) {
    errorSignal.value = err?.message || "Failed to submit direct URL stream";
  } finally {
    loadingSignal.value = false;
  }
};

const normalizeManualTask = (t: any): UploadTask => {
  const speedBps = Number(t.speed) || 0;
  const total = t.total || 0;
  const uploaded = t.uploaded || (t.status === "COMPLETED" ? total : 0);
  const remainingBytes = Math.max(0, total - uploaded);
  const etaSec = speedBps > 0 && remainingBytes > 0 ? remainingBytes / speedBps : null;

  let url = t.resultUrl || "";
  if (!url && t.result) {
    const res = t.result;
    url = typeof res === "string" ? res : res.url || (res.result && res.result.url) || "";
    if (!url && res.filecode) url = `https://streamtape.com/v/${res.filecode}`;
  }

  const filePath = t.filePath || t.file_path || "";
  const isCopy =
    t.source === "COPY" ||
    String(t.id || "").includes("copy") ||
    String(filePath).startsWith("[");

  const status = t.status || "UPLOADING";
  const pct = status === "COMPLETED" ? 100 : t.percent || 0;

  return {
    id: t.id,
    source: isCopy ? "COPY" : "MANUAL",
    name: t.name || (filePath ? filePath.split(/[/\\]/).pop() : "Video File"),
    filePath,
    hostname: t.hostname || t.host || "",
    accountTitle: t.accountTitle || t.account_title || "",
    status,
    progress: status === "COMPLETED" ? 1 : pct / 100,
    percent: pct,
    uploaded,
    total,
    size: t.size || total,
    speed: speedBps,
    eta: etaSec,
    resultUrl: url,
    error: t.error || "",
    createdAt: t.createdAt || t.created_at,
  };
};

// --- WebSocket Event Wire-up ---
export const initWebSocketListeners = (): (() => void) => {
  const handleUploadList = (data: any) => {
    if (data?.status === "ok" && Array.isArray(data.tasks)) {
      hostUploadsSignal.value = data.tasks
        .filter((t: any) => !String(t.id || "").startsWith("auto_"))
        .map(normalizeManualTask);
    }
  };

  const handleLocalFilesResponse = (data: any) => {
    if (data?.status === "ok" && data.files) {
      localFilesSignal.value = data.files;
      if (data.files.length > 0 && !selectedHostFileSignal.value) {
        selectedHostFileSignal.value = data.files[0].path;
      }
    }
  };

  const handleUploadTaskProgress = (payload: any) => {
    const data = payload?.data || payload;
    if (!data) return;

    if (data.metrics) {
      serverMetricsSignal.value = {
        total: data.metrics.total || 0,
        uploadingCount: data.metrics.uploading || 0,
        queuedCount: data.metrics.queued || 0,
        pausedCount: data.metrics.paused || 0,
        completedCount: data.metrics.completed || 0,
        failedCount: data.metrics.failed || 0,
      };
    }

    if (Array.isArray(data.tasks) && data.tasks.length > 0) {
      const pMap = new Map<string, any>(data.tasks.map((p: any) => [p.id, p]));

      // Update hostUploadsSignal in-place
      let hostChanged = false;
      const currentHost = hostUploadsSignal.value || [];
      const nextHost = currentHost.map((u) => {
        if (pMap.has(u.id)) {
          hostChanged = true;
          const p = pMap.get(u.id);
          const total = p.total || u.total || 1;
          const uploaded = p.uploaded ?? u.uploaded;
          const pct = p.percent ?? u.percent ?? 0;
          return {
            ...u,
            uploaded,
            total,
            size: total,
            percent: pct,
            progress: pct / 100,
            speed: p.speed ?? u.speed,
            eta: p.eta ?? u.eta,
          };
        }
        return u;
      });
      if (hostChanged) hostUploadsSignal.value = nextHost;

      // Update autoTasksSignal in-place
      let autoChanged = false;
      const currentAuto = autoTasksSignal.value || [];
      const nextAuto = currentAuto.map((t) => {
        if (pMap.has(t.id)) {
          autoChanged = true;
          const p = pMap.get(t.id);
          const total = p.total || t.total || 1;
          const uploaded = p.uploaded ?? t.uploaded;
          const pct = p.percent ?? t.percent ?? 0;
          return {
            ...t,
            uploaded,
            total,
            percent: pct,
            speed: p.speed ?? t.speed,
          };
        }
        return t;
      });
      if (autoChanged) autoTasksSignal.value = nextAuto;
    }
  };

  const handleHostProgress = (raw: any) => {
    const data = raw?.data || raw;
    if (!data) return;
    const filePath = data.filePath || data.file_path;
    const hostname = data.hostname || data.host;
    const uploadId = data.upload_id || `up_${filePath}_${hostname}`;

    if (String(uploadId).startsWith("auto_")) return;

    const speedBps = Number(data.speed) || 0;
    const total = data.total || 1;
    const uploaded = data.uploaded || 0;
    const remainingBytes = Math.max(0, total - uploaded);
    const etaSec = speedBps > 0 && remainingBytes > 0 ? remainingBytes / speedBps : null;
    const isCopy = String(uploadId).includes("copy") || (filePath && filePath.startsWith("["));

    const prev = hostUploadsSignal.value;
    const existingIndex = prev.findIndex(
      (u) => u.id === uploadId || (filePath && u.filePath === filePath && u.hostname === hostname)
    );
    const name = data.file_name || (filePath ? filePath.split(/[/\\]/).pop() : "Video File");
    const taskObj: UploadTask = {
      id: uploadId,
      source: isCopy ? "COPY" : "MANUAL",
      name,
      filePath,
      hostname,
      accountTitle: data.account_title || data.accountTitle || "",
      status: data.status || "UPLOADING",
      progress: (data.percent || 0) / 100,
      percent: data.percent || 0,
      uploaded,
      total,
      size: total,
      speed: speedBps,
      eta: etaSec,
      lastUpdated: Date.now(),
    };

    if (existingIndex >= 0) {
      const next = [...prev];
      next[existingIndex] = {
        ...next[existingIndex],
        ...taskObj,
      };
      hostUploadsSignal.value = next;
    } else {
      hostUploadsSignal.value = [
        { ...taskObj, createdAt: data.createdAt || new Date().toISOString() },
        ...prev,
      ];
    }
  };

  const handleHostComplete = (raw: any) => {
    const data = raw?.data || raw;
    if (!data) return;
    const filePath = data.filePath || data.file_path;
    const hostname = data.hostname || data.host;
    const uploadId = data.upload_id || `up_${filePath}_${hostname}`;

    if (String(uploadId).startsWith("auto_")) return;

    const res = data.result || {};
    let url = typeof res === "string" ? res : res.url || (res.result && res.result.url) || "";
    if (!url && res.filecode) url = `https://streamtape.com/v/${res.filecode}`;

    hostUploadsSignal.value = hostUploadsSignal.value.map((u) => {
      if (u.id === uploadId || (filePath && u.filePath === filePath && u.hostname === hostname)) {
        return {
          ...u,
          status: "COMPLETED",
          progress: 1.0,
          percent: 100,
          resultUrl: url || u.resultUrl,
          speed: 0,
          eta: 0,
        };
      }
      return u;
    });
    showToast(`Host upload complete!${url ? ` Watch URL: ${url}` : ""}`);
  };

  const handleHostError = (raw: any) => {
    const data = raw?.data || raw;
    if (!data) return;
    const filePath = data.filePath || data.file_path;
    const hostname = data.hostname || data.host;
    const uploadId = data.upload_id || `up_${filePath}_${hostname}`;

    if (String(uploadId).startsWith("auto_")) return;

    hostUploadsSignal.value = hostUploadsSignal.value.map((u) => {
      if (u.id === uploadId || (filePath && u.filePath === filePath && u.hostname === hostname)) {
        return {
          ...u,
          status: "FAILED",
          error: data.message || "Upload failed",
          speed: 0,
          eta: null,
        };
      }
      return u;
    });
    showToast(`Host upload failed: ${data.message}`, "error");
  };

  const handleHostCancelled = (raw: any) => {
    const data = raw?.data || raw;
    if (!data) return;
    const filePath = data.filePath || data.file_path;
    const hostname = data.hostname || data.host;
    const uploadId = data.upload_id || `up_${filePath}_${hostname}`;

    if (String(uploadId).startsWith("auto_")) return;

    hostUploadsSignal.value = hostUploadsSignal.value.map((u) => {
      if (u.id === uploadId || (filePath && u.filePath === filePath && u.hostname === hostname)) {
        return {
          ...u,
          status: "PAUSED",
          error: "Upload paused/cancelled by user",
          speed: 0,
          eta: null,
        };
      }
      return u;
    });
    showToast("Upload cancelled", "info");
  };

  const handleWsOpen = () => {
    refreshAllUploads();
  };

  const handleAutoHistory = (res: any) => {
    if (res && res.status === "ok" && Array.isArray(res.tasks)) {
      autoTasksSignal.value = res.tasks;
    }
  };

  const handleAutoTaskUpdate = (payload: any) => {
    const task = payload?.data || payload;
    if (!task || !task.id) return;
    const prev = autoTasksSignal.value;
    const idx = prev.findIndex((t) => t.id === task.id);
    if (idx >= 0) {
      const next = [...prev];
      next[idx] = { ...next[idx], ...task };
      autoTasksSignal.value = next;
    } else {
      autoTasksSignal.value = [task, ...prev];
    }
  };

  const handleUnifiedUploadList = (res: any) => {
    if (res && res.status === "ok") {
      batch(() => {
        if (Array.isArray(res.manual)) {
          hostUploadsSignal.value = res.manual
            .filter((t: any) => !String(t.id || "").startsWith("auto_"))
            .map(normalizeManualTask);
        }
        if (Array.isArray(res.automotion)) {
          autoTasksSignal.value = res.automotion;
        }
        if (res.metrics) {
          serverMetricsSignal.value = {
            total: res.metrics.total || 0,
            uploadingCount: res.metrics.uploading || 0,
            queuedCount: res.metrics.queued || 0,
            pausedCount: res.metrics.paused || 0,
            completedCount: res.metrics.completed || 0,
            failedCount: res.metrics.failed || 0,
          };
        }
      });
    }
  };

  ws.on("upload/task-progress", handleUploadTaskProgress);
  ws.on("upload/list", handleUnifiedUploadList);
  ws.on("host/upload-list", handleUploadList);
  ws.on("host/local-files", handleLocalFilesResponse);
  ws.on("host/upload-progress", handleHostProgress);
  ws.on("host/upload-complete", handleHostComplete);
  ws.on("host/upload-error", handleHostError);
  ws.on("host/upload-cancelled", handleHostCancelled);
  ws.on("automotion/history", handleAutoHistory);
  ws.on("automotion/task-queued", handleAutoTaskUpdate);
  ws.on("automotion/task-started", handleAutoTaskUpdate);
  ws.on("automotion/task-progress", handleAutoTaskUpdate);
  ws.on("automotion/task-paused", handleAutoTaskUpdate);
  ws.on("automotion/task-completed", handleAutoTaskUpdate);
  ws.on("automotion/task-failed", handleAutoTaskUpdate);
  ws.on("ws/open", handleWsOpen);

  // Subscribe strictly to upload events and perform initial fetch
  ws.subscribe("uploads");
  refreshAllUploads();

  return () => {
    ws.unsubscribe("uploads");
    ws.off("upload/task-progress", handleUploadTaskProgress);
    ws.off("upload/list", handleUnifiedUploadList);
    ws.off("host/upload-list", handleUploadList);
    ws.off("host/local-files", handleLocalFilesResponse);
    ws.off("host/upload-progress", handleHostProgress);
    ws.off("host/upload-complete", handleHostComplete);
    ws.off("host/upload-error", handleHostError);
    ws.off("host/upload-cancelled", handleHostCancelled);
    ws.off("automotion/history", handleAutoHistory);
    ws.off("automotion/task-queued", handleAutoTaskUpdate);
    ws.off("automotion/task-started", handleAutoTaskUpdate);
    ws.off("automotion/task-progress", handleAutoTaskUpdate);
    ws.off("automotion/task-paused", handleAutoTaskUpdate);
    ws.off("automotion/task-completed", handleAutoTaskUpdate);
    ws.off("automotion/task-failed", handleAutoTaskUpdate);
    ws.off("ws/open", handleWsOpen);
  };
};
