import { signal, computed, batch } from "@/lib/signal";
import ws from "@/lib/ws";
import type { FileEntry, UploadTask } from "@/types/app";
import { compareUploadTasksLIFO } from "./helpers";

const MAX_UPLOAD_TASKS = 500;
const MAX_LINK_HEALTH_ENTRIES = 500;

const isActiveUploadStatus = (status?: string): boolean =>
  status === "UPLOADING" || status === "QUEUED" || status === "PAUSED";

const capUploadList = (tasks: UploadTask[], max = MAX_UPLOAD_TASKS): UploadTask[] => {
  if (tasks.length <= max) return tasks;

  const active: UploadTask[] = [];
  const finished: UploadTask[] = [];
  for (const t of tasks) {
    if (isActiveUploadStatus(t.status)) {
      active.push(t);
    } else {
      finished.push(t);
    }
  }

  const remainingSlots = Math.max(0, max - active.length);
  if (remainingSlots === 0) {
    return active;
  }

  finished.sort(compareUploadTasksLIFO);
  return [...active, ...finished.slice(0, remainingSlots)];
};

const capLinkHealthMap = (
  map: Record<string, LinkHealthResult>,
  max = MAX_LINK_HEALTH_ENTRIES
): Record<string, LinkHealthResult> => {
  const keys = Object.keys(map);
  if (keys.length <= max) return map;
  const trimmed: Record<string, LinkHealthResult> = {};
  for (const key of keys.slice(keys.length - max)) {
    trimmed[key] = map[key];
  }
  return trimmed;
};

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
export const showLimitsModalSignal = signal<boolean>(false);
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
    const status = t.status || "QUEUED";
    const uploaded = t.uploaded || (status === "COMPLETED" ? total : 0);
    const speedBps = status === "UPLOADING" ? Number(t.speed) || 0 : 0;
    const remainingBytes = Math.max(0, total - uploaded);
    const etaSec =
      status === "UPLOADING" && speedBps > 0 && remainingBytes > 0 ? remainingBytes / speedBps : null;
    const pct = status === "COMPLETED" ? 100 : t.percent || 0;

    return {
      id: t.id,
      source: "AUTO",
      name: t.file_name || (t.file_path ? t.file_path.split(/[/\\]/).pop() : "Video File"),
      filePath: t.file_path || "",
      hostname: t.host || "streamtape",
      accountTitle: t.account_title || "",
      folderId: t.folder_id || "",
      folderName: t.folder_name || "",
      srcHostname: "local",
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
    if (task.status === "UPLOADING" || task.status === "QUEUED") {
      const fileHostKey = `${task.filePath}::${task.hostname}::${task.accountTitle || ""}`;
      seenFilesAndHosts.add(fileHostKey);
    }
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
      const matchFolder = (task.folderName || task.folder_name || task.folderId || task.folder_id)
        ?.toLowerCase()
        .includes(q);
      const matchSrc = [task.srcHostname, task.srcTitle, task.srcFolderName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
      return Boolean(matchName || matchPath || matchHost || matchTitle || matchFolder || matchSrc);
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

export const handleClearFinished = async (): Promise<void> => {
  batch(() => {
    const remainingAuto = autoTasksSignal.value.filter((t) => isActiveUploadStatus(t.status));
    const remainingHost = hostUploadsSignal.value.filter((t) => isActiveUploadStatus(t.status));
    autoTasksSignal.value = remainingAuto;
    hostUploadsSignal.value = remainingHost;

    if (selectedTaskIdSignal.value) {
      const stillSelected =
        remainingAuto.some((t) => t.id === selectedTaskIdSignal.value) ||
        remainingHost.some((t) => t.id === selectedTaskIdSignal.value);
      if (!stillSelected) {
        selectedTaskIdSignal.value = null;
      }
    }

    if (serverMetricsSignal.value) {
      const m = serverMetricsSignal.value;
      const clearedFinished = (m.completedCount || 0) + (m.failedCount || 0);
      serverMetricsSignal.value = {
        ...m,
        total: Math.max(0, m.total - clearedFinished),
        completedCount: 0,
        failedCount: 0,
      };
    }

    const currentHealth = linkHealthMapSignal.value;
    const healthKeys = Object.keys(currentHealth);
    if (healthKeys.length > 0) {
      const activeIds = new Set<string>();
      for (const t of remainingAuto) {
        if (t.id) activeIds.add(t.id);
      }
      for (const t of remainingHost) {
        if (t.id) activeIds.add(t.id);
      }
      const prunedHealth: Record<string, LinkHealthResult> = {};
      for (const key of healthKeys) {
        if (activeIds.has(key)) {
          prunedHealth[key] = currentHealth[key];
        }
      }
      linkHealthMapSignal.value = prunedHealth;
    }
  });

  await Promise.allSettled([
    ws.request("automotion/clear-history", {}),
    ws.request("host/upload-clear", {}),
  ]);
  showToast("Upload history cleared");
  refreshAllUploads();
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
    void ws
      .request("host/url-upload", {
        source_url: fp,
        hostname: targetHost,
        title: task.accountTitle || "",
        folder_id: task.folderId || "",
        file_name: task.name || "",
      })
      .then((res) => {
        if (res?.status !== "ok") {
          showToast(res?.message || res?.error || "Failed to retry URL upload", "error");
        } else {
          showToast(`Re-streaming URL to ${targetHost.toUpperCase()}...`);
        }
      })
      .catch((err: any) => {
        showToast(err?.message || "Failed to retry URL upload", "error");
      });
  } else if (fp && !fp.startsWith("[")) {
    void ws
      .request("host/upload", {
        upload_id: `reup_${Date.now()}_${task.name || "file"}`,
        hostname: targetHost,
        title: task.accountTitle || "",
        folder_id: task.folderId || "",
        file_path: fp,
      })
      .then((res) => {
        if (res?.status !== "ok") {
          showToast(res?.message || res?.error || "Failed to retry upload", "error");
        } else {
          showToast(`Re-uploading "${task.name}" to ${targetHost.toUpperCase()}...`);
        }
      })
      .catch((err: any) => {
        showToast(err?.message || "Failed to retry upload", "error");
      });
  } else {
    showToast("Cannot auto re-upload: original local file path unavailable", "error");
  }
};

export const handleCheckLinksBatch = async (tasks?: UploadTask[]): Promise<void> => {
  let candidates = (tasks || allUploadsComputed.value)
    .filter((t) => t.resultUrl && /^https?:\/\//i.test(t.resultUrl))
    .slice(0, 30);

  if (!tasks && candidates.length === 0) {
    try {
      const listRes = await ws.request("upload/list", { status: "COMPLETED" });
      if (listRes?.status === "ok") {
        const fetched: UploadTask[] = [];
        if (Array.isArray(listRes.automotion)) {
          for (const t of listRes.automotion) {
            const url = t.video_url || "";
            if (url && /^https?:\/\//i.test(url)) {
              fetched.push({ id: t.id, status: t.status || "COMPLETED", resultUrl: url });
            }
          }
        }
        if (Array.isArray(listRes.manual)) {
          for (const raw of listRes.manual) {
            if (String(raw.id || "").startsWith("auto_")) continue;
            const norm = normalizeManualTask(raw);
            if (norm.resultUrl && /^https?:\/\//i.test(norm.resultUrl)) {
              fetched.push(norm);
            }
          }
        }
        candidates = fetched.slice(0, 30);
      }
    } catch (err) {
      console.error("Failed fetching completed uploads for link check:", err);
    }
  }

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
          delete next[item.task_id];
          next[item.task_id] = item;
        }
        if (item.status === "alive") alive++;
        else if (item.status === "dead") dead++;
      }
      linkHealthMapSignal.value = capLinkHealthMap(next);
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

export const handleDeleteUpload = async (task?: UploadTask | null): Promise<void> => {
  if (!task) return;
  batch(() => {
    if (task.source === "AUTO") {
      autoTasksSignal.value = autoTasksSignal.value.filter((t) => t.id !== task.id);
    } else {
      hostUploadsSignal.value = hostUploadsSignal.value.filter((u) => u.id !== task.id);
    }

    if (serverMetricsSignal.value) {
      const m = serverMetricsSignal.value;
      const next = { ...m, total: Math.max(0, m.total - 1) };
      if (task.status === "UPLOADING") next.uploadingCount = Math.max(0, m.uploadingCount - 1);
      else if (task.status === "QUEUED") next.queuedCount = Math.max(0, m.queuedCount - 1);
      else if (task.status === "PAUSED" || task.status === "CANCELLED") {
        next.pausedCount = Math.max(0, m.pausedCount - 1);
      } else if (task.status === "COMPLETED") next.completedCount = Math.max(0, m.completedCount - 1);
      else if (task.status === "FAILED") next.failedCount = Math.max(0, m.failedCount - 1);
      serverMetricsSignal.value = next;
    }
    if (task.id && task.id in linkHealthMapSignal.value) {
      const nextHealth = { ...linkHealthMapSignal.value };
      delete nextHealth[task.id];
      linkHealthMapSignal.value = nextHealth;
    }
    if (selectedTaskIdSignal.value === task.id) {
      selectedTaskIdSignal.value = null;
    }
  });

  try {
    if (task.source === "AUTO") {
      await ws.request("automotion/task-delete", { id: task.id });
    } else {
      await ws.request("host/upload-delete", { upload_id: task.id });
    }
  } catch (_) {
    // fallback refresh will reconcile state
  }
  showToast("Upload task removed");
  refreshAllUploads();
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

  const uploadId = `up_${Date.now()}_${filePath.split(/[/\\]/).pop()}`;
  const name = filePath.split(/[/\\]/).pop();

  hostUploadsSignal.value = capUploadList([
    {
      id: uploadId,
      source: "MANUAL",
      name,
      filePath,
      hostname: targetHost,
      srcHostname: "local",
      status: "QUEUED",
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
  ]);

  try {
    const res = await ws.request("host/upload", {
      upload_id: uploadId,
      hostname: targetHost,
      file_path: filePath,
    });

    if (res?.status !== "ok") {
      hostUploadsSignal.value = hostUploadsSignal.value.filter((u) => u.id !== uploadId);
      const errMsg = res?.message || res?.error || "Failed to start upload";
      errorSignal.value = errMsg;
      showToast(errMsg, "error");
      return;
    }

    showAddModalSignal.value = false;
    showToast(`Host upload to ${targetHost.toUpperCase()} initiated!`);
  } catch (err: any) {
    hostUploadsSignal.value = hostUploadsSignal.value.filter((u) => u.id !== uploadId);
    const errMsg = err?.message || "Failed to submit upload task";
    errorSignal.value = errMsg;
    showToast(errMsg, "error");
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
  const status = t.status || "UPLOADING";
  const speedBps = status === "UPLOADING" ? Number(t.speed) || 0 : 0;
  const total = t.total || 0;
  const uploaded = t.uploaded || (status === "COMPLETED" ? total : 0);
  const remainingBytes = Math.max(0, total - uploaded);
  const etaSec =
    status === "UPLOADING" && speedBps > 0 && remainingBytes > 0 ? remainingBytes / speedBps : null;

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

  const pct = status === "COMPLETED" ? 100 : t.percent || 0;

  return {
    id: t.id,
    source: isCopy ? "COPY" : "MANUAL",
    name: t.name || (filePath ? filePath.split(/[/\\]/).pop() : "Video File"),
    filePath,
    hostname: t.hostname || t.host || "",
    accountTitle: t.accountTitle || t.account_title || "",
    folderId: t.folderID || t.folder_id || t.folderId || "",
    folderName: t.folderName || t.folder_name || "",
    srcHostname: t.srcHostname || t.src_hostname || "",
    srcTitle: t.srcTitle || t.src_title || "",
    srcFolderName: t.srcFolderName || t.src_folder_name || "",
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
      hostUploadsSignal.value = capUploadList(
        data.tasks
          .filter((t: any) => !String(t.id || "").startsWith("auto_"))
          .map(normalizeManualTask)
      );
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

  let lastMissingRefreshAt = 0;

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
      const seenTaskIds = new Set<string>();

      // Update hostUploadsSignal in-place
      let hostChanged = false;
      const currentHost = hostUploadsSignal.value || [];
      const nextHost = currentHost.map((u) => {
        seenTaskIds.add(u.id);
        if (pMap.has(u.id)) {
          hostChanged = true;
          const p = pMap.get(u.id);
          const total = p.total || u.total || 0;
          const uploaded = p.uploaded ?? u.uploaded;
          const pct = p.percent ?? u.percent ?? 0;
          const nextSpeed = Number(p.speed ?? u.speed ?? 0) || 0;
          const nextEta =
            nextSpeed > 0 && typeof p.eta === "number" && p.eta > 0 ? p.eta : null;
          return {
            ...u,
            status: p.status || u.status,
            uploaded,
            total,
            size: total,
            percent: pct,
            progress: pct / 100,
            speed: nextSpeed,
            eta: nextEta,
          };
        }
        return u;
      });
      if (hostChanged) hostUploadsSignal.value = nextHost;

      // Update autoTasksSignal in-place
      let autoChanged = false;
      const currentAuto = autoTasksSignal.value || [];
      const nextAuto = currentAuto.map((t) => {
        seenTaskIds.add(t.id);
        if (pMap.has(t.id)) {
          autoChanged = true;
          const p = pMap.get(t.id);
          const total = p.total || t.total || 0;
          const uploaded = p.uploaded ?? t.uploaded;
          const pct = p.percent ?? t.percent ?? 0;
          return {
            ...t,
            status: p.status || t.status,
            uploaded,
            total,
            percent: pct,
            speed: Number(p.speed ?? t.speed ?? 0) || 0,
          };
        }
        return t;
      });
      if (autoChanged) autoTasksSignal.value = nextAuto;

      // Refresh full upload list (throttled) if an active backend task isn't yet in local state
      const hasMissingActive = data.tasks.some((p: any) => p?.id && !seenTaskIds.has(p.id));
      if (hasMissingActive) {
        const now = Date.now();
        if (now - lastMissingRefreshAt >= 2000) {
          lastMissingRefreshAt = now;
          refreshAllUploads();
        }
      }
    }
  };

  const findManualTaskIndex = (
    list: UploadTask[],
    rawUploadId: string | undefined,
    filePath: string | undefined,
    hostname: string | undefined,
    accountTitle: string | undefined
  ): number => {
    if (rawUploadId) {
      return list.findIndex((u) => u.id === rawUploadId);
    }
    if (!filePath) return -1;
    const acc = accountTitle || "";
    const activeIdx = list.findIndex(
      (u) =>
        isActiveUploadStatus(u.status) &&
        u.filePath === filePath &&
        u.hostname === hostname &&
        (!acc || (u.accountTitle || "") === acc)
    );
    if (activeIdx >= 0) return activeIdx;
    return list.findIndex(
      (u) =>
        u.filePath === filePath &&
        u.hostname === hostname &&
        (!acc || (u.accountTitle || "") === acc)
    );
  };

  const handleHostProgress = (raw: any) => {
    const data = raw?.data || raw;
    if (!data) return;
    const filePath = data.filePath || data.file_path;
    const hostname = data.hostname || data.host;
    const rawUploadId = data.upload_id ? String(data.upload_id) : "";
    const uploadId = rawUploadId || `up_${filePath}_${hostname}`;
    const accountTitle = data.account_title || data.accountTitle || "";
    const folderId = data.folder_id || data.folderID || data.folderId || "";
    const folderName = data.folder_name || data.folderName || "";
    const srcHostname = data.src_hostname || data.srcHostname || "";
    const srcTitle = data.src_title || data.srcTitle || "";
    const srcFolderName = data.src_folder_name || data.srcFolderName || "";

    if (String(uploadId).startsWith("auto_")) return;

    const status = data.status || "UPLOADING";
    const speedBps = status === "UPLOADING" ? Number(data.speed) || 0 : 0;
    const total = data.total || 0;
    const uploaded = data.uploaded || 0;
    const remainingBytes = Math.max(0, total - uploaded);
    const etaSec =
      status === "UPLOADING" && speedBps > 0 && remainingBytes > 0 ? remainingBytes / speedBps : null;
    const isCopy = String(uploadId).includes("copy") || (filePath && filePath.startsWith("["));

    const prev = hostUploadsSignal.value;
    const existingIndex = findManualTaskIndex(prev, rawUploadId || undefined, filePath, hostname, accountTitle);
    const name = data.file_name || (filePath ? filePath.split(/[/\\]/).pop() : "Video File");
    const taskObj: UploadTask = {
      id: uploadId,
      source: isCopy ? "COPY" : "MANUAL",
      name,
      filePath,
      hostname,
      accountTitle,
      folderId,
      folderName,
      srcHostname,
      srcTitle,
      srcFolderName,
      status,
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
      const existing = next[existingIndex];
      next[existingIndex] = {
        ...existing,
        ...taskObj,
        total: total || existing.total || 0,
        size: total || existing.size || existing.total || 0,
        accountTitle: accountTitle || existing.accountTitle || "",
        folderId: folderId || existing.folderId || "",
        folderName: folderName || existing.folderName || "",
        srcHostname: srcHostname || existing.srcHostname || "",
        srcTitle: srcTitle || existing.srcTitle || "",
        srcFolderName: srcFolderName || existing.srcFolderName || "",
      };
      hostUploadsSignal.value = next;
    } else {
      hostUploadsSignal.value = capUploadList([
        { ...taskObj, createdAt: data.createdAt || new Date().toISOString() },
        ...prev,
      ]);
    }
  };

  const handleHostComplete = (raw: any) => {
    const data = raw?.data || raw;
    if (!data) return;
    const filePath = data.filePath || data.file_path;
    const hostname = data.hostname || data.host;
    const rawUploadId = data.upload_id ? String(data.upload_id) : "";
    const accountTitle = data.account_title || data.accountTitle || "";

    if (rawUploadId.startsWith("auto_")) return;

    const res = data.result || {};
    let url = typeof res === "string" ? res : res.url || (res.result && res.result.url) || "";
    if (!url && res.filecode) url = `https://streamtape.com/v/${res.filecode}`;

    const prev = hostUploadsSignal.value;
    const matchIdx = findManualTaskIndex(prev, rawUploadId || undefined, filePath, hostname, accountTitle);
    if (matchIdx >= 0) {
      const next = [...prev];
      const u = next[matchIdx];
      next[matchIdx] = {
        ...u,
        status: "COMPLETED",
        progress: 1.0,
        percent: 100,
        uploaded: u.total && u.total > 0 ? u.total : u.uploaded,
        resultUrl: url || u.resultUrl,
        speed: 0,
        eta: null,
      };
      hostUploadsSignal.value = next;
    }
    showToast(`Host upload complete!${url ? ` Watch URL: ${url}` : ""}`);
  };

  const handleHostError = (raw: any) => {
    const data = raw?.data || raw;
    if (!data) return;
    const filePath = data.filePath || data.file_path;
    const hostname = data.hostname || data.host;
    const rawUploadId = data.upload_id ? String(data.upload_id) : "";
    const accountTitle = data.account_title || data.accountTitle || "";

    if (rawUploadId.startsWith("auto_")) return;

    const errText = String(data.message || "");
    if (errText.toLowerCase().includes("context canceled")) {
      handleHostCancelled(raw);
      return;
    }

    const prev = hostUploadsSignal.value;
    const matchIdx = findManualTaskIndex(prev, rawUploadId || undefined, filePath, hostname, accountTitle);
    if (matchIdx >= 0) {
      const next = [...prev];
      next[matchIdx] = {
        ...next[matchIdx],
        status: "FAILED",
        error: data.message || "Upload failed",
        speed: 0,
        eta: null,
      };
      hostUploadsSignal.value = next;
    }
    showToast(`Host upload failed: ${data.message}`, "error");
  };

  const handleHostCancelled = (raw: any) => {
    const data = raw?.data || raw;
    if (!data) return;
    const filePath = data.filePath || data.file_path;
    const hostname = data.hostname || data.host;
    const rawUploadId = data.upload_id ? String(data.upload_id) : "";
    const accountTitle = data.account_title || data.accountTitle || "";

    if (rawUploadId.startsWith("auto_")) return;

    const prev = hostUploadsSignal.value;
    const matchIdx = findManualTaskIndex(prev, rawUploadId || undefined, filePath, hostname, accountTitle);
    if (matchIdx >= 0) {
      const next = [...prev];
      next[matchIdx] = {
        ...next[matchIdx],
        status: "CANCELLED",
        error: "",
        speed: 0,
        eta: null,
      };
      hostUploadsSignal.value = next;
    }
    showToast("Upload canceled by user", "info");
  };

  const handleWsOpen = () => {
    refreshAllUploads();
  };

  const handleAutoHistory = (res: any) => {
    if (res && res.status === "ok" && Array.isArray(res.tasks)) {
      autoTasksSignal.value = capUploadList(res.tasks);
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
      autoTasksSignal.value = capUploadList([task, ...prev]);
    }
  };

  const handleUnifiedUploadList = (res: any) => {
    if (res && res.status === "ok") {
      batch(() => {
        if (Array.isArray(res.manual)) {
          hostUploadsSignal.value = capUploadList(
            res.manual
              .filter((t: any) => !String(t.id || "").startsWith("auto_"))
              .map(normalizeManualTask)
          );
        }
        if (Array.isArray(res.automotion)) {
          autoTasksSignal.value = capUploadList(res.automotion);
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
