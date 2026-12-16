import { computed } from "@/lib/signal";
import type { UploadTask } from "@/types/app";
import { compareUploadTasksLIFO } from "./helpers";
import {
  MAX_LINK_HEALTH_ENTRIES,
  MAX_UPLOAD_TASKS,
  autoTasksSignal,
  hostUploadsSignal,
  searchQuerySignal,
  selectedTaskIdSignal,
  serverMetricsSignal,
  sortBySignal,
  statusFilterSignal,
  type LinkHealthResult,
  type UploadMetrics,
} from "./state";

export const isActiveUploadStatus = (status?: string): boolean =>
  status === "UPLOADING" || status === "QUEUED" || status === "PAUSED";

export const capUploadList = (tasks: UploadTask[], max = MAX_UPLOAD_TASKS): UploadTask[] => {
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
  if (remainingSlots === 0) return active;

  finished.sort(compareUploadTasksLIFO);
  return [...active, ...finished.slice(0, remainingSlots)];
};

export const capLinkHealthMap = (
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

export const extractResultUrl = (rawResult: any, fallbackUrl = ""): string => {
  if (fallbackUrl) return fallbackUrl;
  if (!rawResult) return "";
  let url =
    typeof rawResult === "string"
      ? rawResult
      : rawResult.url || (rawResult.result && rawResult.result.url) || "";
  if (!url && rawResult.filecode) {
    url = `https://streamtape.com/v/${rawResult.filecode}`;
  }
  return url;
};

export const mapServerMetrics = (metrics: any): UploadMetrics => ({
  total: metrics.total || 0,
  uploadingCount: metrics.uploading || 0,
  queuedCount: metrics.queued || 0,
  pausedCount: metrics.paused || 0,
  completedCount: metrics.completed || 0,
  failedCount: metrics.failed || 0,
});

export const normalizeAutoTask = (t: any): UploadTask => {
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
    status,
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
};

export const normalizeManualTask = (t: any): UploadTask => {
  const status = t.status || "UPLOADING";
  const speedBps = status === "UPLOADING" ? Number(t.speed) || 0 : 0;
  const total = t.total || 0;
  const uploaded = t.uploaded || (status === "COMPLETED" ? total : 0);
  const remainingBytes = Math.max(0, total - uploaded);
  const etaSec =
    status === "UPLOADING" && speedBps > 0 && remainingBytes > 0 ? remainingBytes / speedBps : null;

  const url = extractResultUrl(t.result, t.resultUrl || "");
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

const matchesSearchQuery = (task: UploadTask, query: string): boolean => {
  const q = query.toLowerCase();
  return Boolean(
    task.name?.toLowerCase().includes(q) ||
      task.filePath?.toLowerCase().includes(q) ||
      task.hostname?.toLowerCase().includes(q) ||
      task.accountTitle?.toLowerCase().includes(q) ||
      (task.folderName || task.folder_name || task.folderId || task.folder_id)
        ?.toLowerCase()
        .includes(q) ||
      [task.srcHostname, task.srcTitle, task.srcFolderName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
  );
};

// Unified list of all uploads (AutoMotion + Manual Host Uploads), ordered Last-In-First-Out
export const allUploadsComputed = computed<UploadTask[]>(() => {
  const normalizedAuto = autoTasksSignal.value.map(normalizeAutoTask);
  const hostUploads = hostUploadsSignal.value;

  const seenIds = new Set<string>();
  const seenFilesAndHosts = new Set<string>();
  const merged: UploadTask[] = [];

  for (const task of normalizedAuto) {
    if (!task || !task.id || seenIds.has(task.id)) continue;
    seenIds.add(task.id);
    if (task.status === "UPLOADING" || task.status === "QUEUED") {
      seenFilesAndHosts.add(`${task.filePath}::${task.hostname}::${task.accountTitle || ""}`);
    }
    merged.push(task);
  }

  for (const task of hostUploads) {
    if (!task || !task.id || seenIds.has(task.id)) continue;
    if (String(task.id).startsWith("auto_")) continue;
    const fileHostKey = `${task.filePath}::${task.hostname}::${task.accountTitle || ""}`;
    if (
      seenFilesAndHosts.has(fileHostKey) &&
      (task.status === "UPLOADING" || task.status === "QUEUED")
    ) {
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
    return searchQuery.trim() === "" || matchesSearchQuery(task, searchQuery);
  });

  if (sortBy === "newest") {
    return list;
  }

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
