import { batch } from "@/lib/signal";
import ws from "@/lib/ws";
import type { UploadTask } from "@/types/app";
import { refreshAllUploads } from "./actions";
import {
  capUploadList,
  extractResultUrl,
  isActiveUploadStatus,
  mapServerMetrics,
  normalizeManualTask,
} from "./normalizers";
import {
  autoTasksSignal,
  clearToastTimer,
  hostUploadsSignal,
  localFilesSignal,
  selectedHostFileSignal,
  serverMetricsSignal,
  showToast,
} from "./state";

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

const applyTaskProgressPatch = (
  pMap: Map<string, any>,
  seenTaskIds: Set<string>
): void => {
  let hostChanged = false;
  const nextHost = (hostUploadsSignal.value || []).map((u) => {
    seenTaskIds.add(u.id);
    const p = pMap.get(u.id);
    if (!p) return u;
    hostChanged = true;
    const total = p.total || u.total || 0;
    const pct = p.percent ?? u.percent ?? 0;
    const nextSpeed = Number(p.speed ?? u.speed ?? 0) || 0;
    return {
      ...u,
      status: p.status || u.status,
      uploaded: p.uploaded ?? u.uploaded,
      total,
      size: total,
      percent: pct,
      progress: pct / 100,
      speed: nextSpeed,
      eta: nextSpeed > 0 && typeof p.eta === "number" && p.eta > 0 ? p.eta : null,
    };
  });
  if (hostChanged) hostUploadsSignal.value = nextHost;

  let autoChanged = false;
  const nextAuto = (autoTasksSignal.value || []).map((t) => {
    seenTaskIds.add(t.id);
    const p = pMap.get(t.id);
    if (!p) return t;
    autoChanged = true;
    return {
      ...t,
      status: p.status || t.status,
      uploaded: p.uploaded ?? t.uploaded,
      total: p.total || t.total || 0,
      percent: p.percent ?? t.percent ?? 0,
      speed: Number(p.speed ?? t.speed ?? 0) || 0,
    };
  });
  if (autoChanged) autoTasksSignal.value = nextAuto;
};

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

const handleHostProgress = (raw: any) => {
  const data = raw?.data || raw;
  if (!data) return;
  const filePath = data.filePath || data.file_path;
  const hostname = data.hostname || data.host;
  const rawUploadId = data.upload_id ? String(data.upload_id) : "";
  const uploadId = rawUploadId || `up_${filePath}_${hostname}`;
  if (String(uploadId).startsWith("auto_")) return;

  const accountTitle = data.account_title || data.accountTitle || "";
  const folderId = data.folder_id || data.folderID || data.folderId || "";
  const folderName = data.folder_name || data.folderName || "";
  const srcHostname = data.src_hostname || data.srcHostname || "";
  const srcTitle = data.src_title || data.srcTitle || "";
  const srcFolderName = data.src_folder_name || data.srcFolderName || "";

  const status = data.status || "UPLOADING";
  const speedBps = status === "UPLOADING" ? Number(data.speed) || 0 : 0;
  const total = data.total || 0;
  const uploaded = data.uploaded || 0;
  const remainingBytes = Math.max(0, total - uploaded);
  const etaSec =
    status === "UPLOADING" && speedBps > 0 && remainingBytes > 0 ? remainingBytes / speedBps : null;
  const isCopy = String(uploadId).includes("copy") || (filePath && filePath.startsWith("["));

  const prev = hostUploadsSignal.value;
  const existingIndex = findManualTaskIndex(
    prev,
    rawUploadId || undefined,
    filePath,
    hostname,
    accountTitle
  );
  const taskObj: UploadTask = {
    id: uploadId,
    source: isCopy ? "COPY" : "MANUAL",
    name: data.file_name || (filePath ? filePath.split(/[/\\]/).pop() : "Video File"),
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

const updateManualTaskMatch = (
  raw: any,
  updater: (task: UploadTask, data: any) => UploadTask
): any | null => {
  const data = raw?.data || raw;
  if (!data) return null;
  const rawUploadId = data.upload_id ? String(data.upload_id) : "";
  if (rawUploadId.startsWith("auto_")) return null;

  const prev = hostUploadsSignal.value;
  const matchIdx = findManualTaskIndex(
    prev,
    rawUploadId || undefined,
    data.filePath || data.file_path,
    data.hostname || data.host,
    data.account_title || data.accountTitle || ""
  );
  if (matchIdx >= 0) {
    const next = [...prev];
    next[matchIdx] = updater(next[matchIdx], data);
    hostUploadsSignal.value = next;
  }
  return data;
};

const handleHostComplete = (raw: any) => {
  let watchUrl = "";
  const data = updateManualTaskMatch(raw, (u, d) => {
    watchUrl = extractResultUrl(d.result);
    return {
      ...u,
      status: "COMPLETED",
      progress: 1.0,
      percent: 100,
      uploaded: u.total && u.total > 0 ? u.total : u.uploaded,
      resultUrl: watchUrl || u.resultUrl,
      speed: 0,
      eta: null,
    };
  });
  if (!data) return;
  if (!watchUrl) watchUrl = extractResultUrl(data.result);
  showToast(`Host upload complete!${watchUrl ? ` Watch URL: ${watchUrl}` : ""}`);
};

const handleHostCancelled = (raw: any) => {
  const data = updateManualTaskMatch(raw, (u) => ({
    ...u,
    status: "CANCELLED",
    error: "",
    speed: 0,
    eta: null,
  }));
  if (data) showToast("Upload canceled by user", "info");
};

const handleHostError = (raw: any) => {
  const data = raw?.data || raw;
  if (!data) return;
  const rawUploadId = data.upload_id ? String(data.upload_id) : "";
  if (rawUploadId.startsWith("auto_")) return;

  if (String(data.message || "").toLowerCase().includes("context canceled")) {
    handleHostCancelled(raw);
    return;
  }

  updateManualTaskMatch(raw, (u, d) => ({
    ...u,
    status: "FAILED",
    error: d.message || "Upload failed",
    speed: 0,
    eta: null,
  }));
  showToast(`Host upload failed: ${data.message}`, "error");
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
  if (!res || res.status !== "ok") return;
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
      serverMetricsSignal.value = mapServerMetrics(res.metrics);
    }
  });
};

export const initWebSocketListeners = (): (() => void) => {
  let lastMissingRefreshAt = 0;

  const handleUploadTaskProgress = (payload: any) => {
    const data = payload?.data || payload;
    if (!data) return;
    let hasMissingActive = false;

    batch(() => {
      if (data.metrics) {
        serverMetricsSignal.value = mapServerMetrics(data.metrics);
      }
      if (Array.isArray(data.tasks) && data.tasks.length > 0) {
        const pMap = new Map<string, any>(data.tasks.map((p: any) => [p.id, p]));
        const seenTaskIds = new Set<string>();
        applyTaskProgressPatch(pMap, seenTaskIds);
        hasMissingActive = data.tasks.some((p: any) => p?.id && !seenTaskIds.has(p.id));
      }
    });

    if (hasMissingActive) {
      const now = Date.now();
      if (now - lastMissingRefreshAt >= 2000) {
        lastMissingRefreshAt = now;
        refreshAllUploads();
      }
    }
  };

  const handleWsOpen = () => refreshAllUploads();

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

  ws.subscribe("uploads");
  refreshAllUploads();

  return () => {
    clearToastTimer();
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
