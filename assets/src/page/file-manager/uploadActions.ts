/**
 * Host upload modal, batch host uploads, and WebSocket upload progress listeners.
 */

import { batch } from "@/lib/signal";
import ws from "@/lib/ws";
import {
  formatBytes,
  getHostMeta,
  getHostProviders,
  isAccountConfigured,
  joinPath,
} from "./helpers";
import { clearSelection, fetchList } from "./fileActions";
import {
  appendUploadLogs,
  clearToastTimeout,
  fileStore,
  hostGroup,
  showToast,
  type LocalFileEntry,
} from "./state";

let activeUploadIds = new Set<string>();

export const fetchHostConfigs = async (): Promise<void> => {
  try {
    const res = await hostGroup.get("read", {});
    const hosts = res?.host || res?.hosts;
    if (res?.status === "ok" && hosts) {
      fileStore.hostConfigs.value = hosts;
    }
  } catch (e) {
    console.error("Failed to fetch host configs:", e);
  }
};

export const batchUploadToHost = (
  hostname: string,
  accountTitle = "",
  folderID = ""
): void => {
  const selected = fileStore.selectedItems.value.filter((f) => f.type !== "folder");
  if (selected.length === 0) {
    showToast("No files selected to upload", "warning");
    return;
  }
  const meta = getHostMeta(hostname);
  selected.forEach((item) => {
    const fullPath = joinPath(fileStore.currentPath.value, item.name);
    ws.send("host/upload", {
      hostname,
      title: accountTitle,
      folder_id: folderID,
      file_path: fullPath,
    });
  });
  showToast(`Queued ${selected.length} file(s) for upload to ${meta.label}`, "success");
  clearSelection();
};

export const openHostUpload = (
  item: LocalFileEntry,
  hostname = "",
  preferredAccountTitle = ""
): void => {
  const configured = fileStore.configuredProviders.value;
  const effectiveHost = hostname || (configured.length > 0 ? configured[0].id : "streamtape");
  const fullPath = joinPath(fileStore.currentPath.value, item.name);
  const now = new Date().toLocaleTimeString();
  const meta = getHostMeta(effectiveHost);
  const accounts = (fileStore.hostConfigs.value?.[effectiveHost]?.upload || []).filter(
    isAccountConfigured
  );
  const defaultAccount = preferredAccountTitle || accounts[0]?.title || "";

  batch(() => {
    fileStore.hostUploadModal.value = {
      open: true,
      item,
      hostname: effectiveHost,
      accountTitle: defaultAccount,
      folderID: "",
      filePath: fullPath,
    };
    fileStore.uploadLogs.value = [
      `[${now}] [INIT] Selected file: ${item.name} (${formatBytes(item.size)})`,
      `[${now}] [INIT] Target Host: ${meta.label.toUpperCase()}${defaultAccount ? ` (${defaultAccount})` : ""}`,
      `[${now}] [READY] Click "Start Upload" to begin streaming to ${meta.label}.`,
    ];
    fileStore.activeUploadProgress.value = null;
    fileStore.uploadResult.value = null;
    fileStore.uploadError.value = null;
    fileStore.isUploadingHost.value = false;
  });
};

const startBroadcastHostUpload = (filePath: string, folderID: string): void => {
  const now = new Date().toLocaleTimeString();
  const cfg = fileStore.hostConfigs.value || {};
  const targets: Array<{ hostname: string; label: string; title: string }> = [];

  getHostProviders().forEach((p) => {
    const list = (cfg?.[p.id]?.upload || []).filter(isAccountConfigured);
    list.forEach((acc) => {
      targets.push({ hostname: p.id, label: p.label, title: acc.title || "" });
    });
  });

  if (targets.length === 0) {
    fileStore.uploadError.value =
      "No configured host accounts found. Configure a host account first.";
    showToast("No configured host accounts found", "error");
    return;
  }

  batch(() => {
    fileStore.isUploadingHost.value = true;
    fileStore.uploadError.value = null;
    fileStore.uploadResult.value = null;
    appendUploadLogs(
      `[${now}] [START] Dispatching ${targets.length} upload task(s) across configured hosts: ${targets
        .map((t) => `${t.label}${t.title ? ` (${t.title})` : ""}`)
        .join(", ")}`
    );
  });

  activeUploadIds = new Set<string>();
  targets.forEach((t, idx) => {
    const uid = `fm_up_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
    activeUploadIds.add(uid);
    ws.send("host/upload", {
      upload_id: uid,
      hostname: t.hostname,
      title: t.title,
      folder_id: folderID || "",
      file_path: filePath,
    });
  });
};

export const startHostUpload = (): void => {
  const modal = fileStore.hostUploadModal.value;
  if (!modal.open || !modal.filePath) return;

  if (modal.hostname === "all") {
    startBroadcastHostUpload(modal.filePath, modal.folderID);
    return;
  }

  const now = new Date().toLocaleTimeString();
  const meta = getHostMeta(modal.hostname);
  batch(() => {
    fileStore.isUploadingHost.value = true;
    fileStore.uploadError.value = null;
    fileStore.uploadResult.value = null;
    appendUploadLogs(
      `[${now}] [START] Connecting to ${meta.label.toUpperCase()}${
        modal.accountTitle ? ` [${modal.accountTitle}]` : ""
      }${modal.folderID ? ` (folder: ${modal.folderID})` : ""} upload server...`,
      `[${now}] [STREAM] Preparing streaming payload...`
    );
  });

  const uploadPath =
    modal.filePath ||
    modal.item?.path ||
    joinPath(fileStore.currentPath.value, modal.item?.name || "");
  const uid = `fm_up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  activeUploadIds = new Set<string>([uid]);
  ws.send("host/upload", {
    upload_id: uid,
    hostname: modal.hostname,
    title: modal.accountTitle || "",
    folder_id: modal.folderID || "",
    file_path: uploadPath,
  });
};

export const closeHostUpload = (): void => {
  activeUploadIds = new Set<string>();
  fileStore.hostUploadModal.value = {
    ...fileStore.hostUploadModal.value,
    open: false,
  };
};

const resolveUploadResultUrl = (res: any, host: string): string => {
  if (typeof res === "string") return res;
  if (res?.result?.url) return res.result.url;
  if (res?.url) return res.url;
  if (res?.watch_url) return res.watch_url;
  if (res?.link) return res.link;
  if (host === "streamtape" && res?.result?.file_id) {
    return `https://streamtape.com/v/${res.result.file_id}`;
  }
  return "";
};

export const initWebSocketListeners = (): (() => void) => {
  void fetchList();
  void fetchHostConfigs();

  let lastProgressLogTime = 0;

  const matchesModalUpload = (data: any): boolean => {
    if (!fileStore.hostUploadModal.value.open || activeUploadIds.size === 0) return false;
    return data?.upload_id ? activeUploadIds.has(String(data.upload_id)) : false;
  };

  const handleProgress = (data: any) => {
    if (!matchesModalUpload(data)) return;
    const nowTs = Date.now();
    const nowStr = new Date().toLocaleTimeString();

    batch(() => {
      fileStore.activeUploadProgress.value = {
        percent: Number(data.percent || 0),
        uploaded: Number(data.uploaded || 0),
        total: Number(data.total || 0),
        speed: Number(data.speed || 0),
      };

      if (nowTs - lastProgressLogTime > 2000 || Number(data.percent || 0) >= 100) {
        lastProgressLogTime = nowTs;
        const speedStr = data.speed ? `${formatBytes(data.speed)}/s` : "calculating...";
        appendUploadLogs(
          `[${nowStr}] [PROGRESS] ${Number(data.percent || 0).toFixed(1)}% | ${formatBytes(
            data.uploaded
          )} / ${formatBytes(data.total)} | ${speedStr}`
        );
      }
    });
  };

  const handleComplete = (data: any) => {
    if (!matchesModalUpload(data)) return;
    const nowStr = new Date().toLocaleTimeString();
    if (data?.upload_id) activeUploadIds.delete(String(data.upload_id));
    const allDone = activeUploadIds.size === 0;

    const res = data.result || {};
    const host = String(
      data.hostname || fileStore.hostUploadModal.value.hostname || ""
    ).toLowerCase();
    const url = resolveUploadResultUrl(res, host);

    batch(() => {
      if (allDone) fileStore.isUploadingHost.value = false;
      fileStore.uploadResult.value =
        typeof res === "object" && res !== null
          ? { ...res, formattedUrl: url }
          : { value: res, formattedUrl: url };
      appendUploadLogs(
        `[${nowStr}] [SUCCESS]${host ? ` [${host.toUpperCase()}]` : ""} File streaming completed successfully!`,
        url
          ? `[${nowStr}] [LINK] Watch URL: ${url}`
          : `[${nowStr}] [RESPONSE] ${JSON.stringify(res)}`
      );
    });
  };

  const handleError = (data: any) => {
    if (!matchesModalUpload(data)) return;
    const nowStr = new Date().toLocaleTimeString();
    if (data?.upload_id) activeUploadIds.delete(String(data.upload_id));
    const allDone = activeUploadIds.size === 0;
    batch(() => {
      if (allDone) fileStore.isUploadingHost.value = false;
      fileStore.uploadError.value = data.message || "Upload failed";
      appendUploadLogs(`[${nowStr}] [ERROR] Upload failed: ${data.message || "Unknown error"}`);
    });
  };

  let initializedOpen = false;
  const handleWsOpen = () => {
    if (!initializedOpen) {
      initializedOpen = true;
      if (fileStore.isLoading.value) return;
    }
    void fetchList();
    void fetchHostConfigs();
  };

  ws.on("ws/open", handleWsOpen);
  ws.on("host/upload-progress", handleProgress);
  ws.on("host/upload-complete", handleComplete);
  ws.on("host/upload-error", handleError);

  return () => {
    clearToastTimeout();
    ws.off("ws/open", handleWsOpen);
    ws.off("host/upload-progress", handleProgress);
    ws.off("host/upload-complete", handleComplete);
    ws.off("host/upload-error", handleError);
  };
};
