import { batch } from "@/lib/signal";
import ws from "@/lib/ws";
import type { UploadTask } from "@/types/app";
import {
  allUploadsComputed,
  capLinkHealthMap,
  capUploadList,
  isActiveUploadStatus,
  normalizeManualTask,
} from "./normalizers";
import {
  autoTasksSignal,
  checkingLinksSignal,
  directFileNameSignal,
  directUrlSignal,
  errorSignal,
  hostUploadsSignal,
  linkHealthMapSignal,
  loadingSignal,
  selectedHostFileSignal,
  selectedTaskIdSignal,
  serverMetricsSignal,
  showAddModalSignal,
  showToast,
  statusFilterSignal,
  targetAccountTitleSignal,
  targetFolderIdSignal,
  targetHostProviderSignal,
  type LinkHealthResult,
} from "./state";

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

const pruneLinkHealthForActive = (activeTasks: UploadTask[]): void => {
  const currentHealth = linkHealthMapSignal.value;
  const healthKeys = Object.keys(currentHealth);
  if (healthKeys.length === 0) return;

  const activeIds = new Set<string>();
  for (const t of activeTasks) {
    if (t.id) activeIds.add(t.id);
  }

  const prunedHealth: Record<string, LinkHealthResult> = {};
  for (const key of healthKeys) {
    if (activeIds.has(key)) {
      prunedHealth[key] = currentHealth[key];
    }
  }
  linkHealthMapSignal.value = prunedHealth;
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

    pruneLinkHealthForActive([...remainingAuto, ...remainingHost]);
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

const retryUrlUpload = (task: UploadTask, fp: string, targetHost: string): void => {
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
};

const retryLocalFileUpload = (task: UploadTask, fp: string, targetHost: string): void => {
  void ws
    .request("host/upload", {
      upload_id: `reup_${Date.now()}_${task.name || "file"}`,
      hostname: targetHost,
      title: task.accountTitle || "",
      folder_id: task.folderId || "",
      file_path: fp,
    })
    .then((res) => {
      if (res?.duplicate || res?.status === "duplicate") {
        return;
      }
      if (res?.status !== "ok") {
        showToast(res?.message || res?.error || "Failed to retry upload", "error");
      } else {
        showToast(`Re-uploading "${task.name}" to ${targetHost.toUpperCase()}...`);
      }
    })
    .catch((err: any) => {
      showToast(err?.message || "Failed to retry upload", "error");
    });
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
    retryUrlUpload(task, fp, targetHost);
  } else if (fp && !fp.startsWith("[")) {
    retryLocalFileUpload(task, fp, targetHost);
  } else {
    showToast("Cannot auto re-upload: original local file path unavailable", "error");
  }
};

const fetchCompletedLinkCandidates = async (): Promise<UploadTask[]> => {
  try {
    const listRes = await ws.request("upload/list", { status: "COMPLETED" });
    if (listRes?.status !== "ok") return [];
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
    return fetched.slice(0, 30);
  } catch (err) {
    console.error("Failed fetching completed uploads for link check:", err);
    return [];
  }
};

export const handleCheckLinksBatch = async (tasks?: UploadTask[]): Promise<void> => {
  let candidates = (tasks || allUploadsComputed.value)
    .filter((t) => t.resultUrl && /^https?:\/\//i.test(t.resultUrl))
    .slice(0, 30);

  if (!tasks && candidates.length === 0) {
    candidates = await fetchCompletedLinkCandidates();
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

  const name = filePath.split(/[/\\]/).pop();
  const uploadId = `up_${Date.now()}_${name}`;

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
    if (res?.duplicate || res?.status === "duplicate" || res?.skipped) {
      hostUploadsSignal.value = hostUploadsSignal.value.filter((u) => u.id !== uploadId);
      showAddModalSignal.value = false;
      if (res?.skipped) showToast(res?.message || "Skipped duplicate upload", "info");
      return;
    }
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
