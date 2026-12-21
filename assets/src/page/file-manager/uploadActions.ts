/**
 * Host upload modal, batch host uploads, and WebSocket upload progress listeners.
 */

import { batch } from "@/lib/signal";
import ws from "@/lib/ws";
import {
  getHostMeta,
  getHostProviders,
  isAccountConfigured,
  joinPath,
} from "./helpers";
import { clearSelection, fetchList } from "./fileActions";
import {
  clearToastTimeout,
  fileStore,
  hostGroup,
  showToast,
  type LocalFileEntry,
} from "./state";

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
  const accounts = (fileStore.hostConfigs.value?.[effectiveHost]?.upload || []).filter(isAccountConfigured);
  const defaultAccount = preferredAccountTitle || accounts[0]?.title || "";

  batch(() => {
    fileStore.hostUploadModal.value = {
      open: true,
      item,
      hostname: effectiveHost,
      accountTitle: defaultAccount,
      folderID: "",
      filePath: joinPath(fileStore.currentPath.value, item.name),
    };
    fileStore.uploadLogs.value = [];
    fileStore.activeUploadProgress.value = null;
    fileStore.uploadResult.value = null;
    fileStore.uploadError.value = null;
    fileStore.isUploadingHost.value = false;
  });
};

const collectBroadcastTargets = () => {
  const cfg = fileStore.hostConfigs.value || {};
  const targets: Array<{ hostname: string; label: string; title: string }> = [];
  getHostProviders().forEach((p) => {
    const list = (cfg?.[p.id]?.upload || []).filter(isAccountConfigured);
    list.forEach((acc) => targets.push({ hostname: p.id, label: p.label, title: acc.title || "" }));
  });
  return targets;
};

const startBroadcastHostUpload = (filePath: string, folderID: string, itemName: string): boolean => {
  const targets = collectBroadcastTargets();
  if (targets.length === 0) {
    fileStore.uploadError.value = "No configured host accounts found. Configure a host account first.";
    showToast("No configured host accounts found", "error");
    return false;
  }
  targets.forEach((t, idx) => {
    ws.send("host/upload", {
      upload_id: `fm_up_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      hostname: t.hostname,
      title: t.title,
      folder_id: folderID || "",
      file_path: filePath,
    });
  });
  showToast(`Started uploading "${itemName}" to ${targets.length} host(s)`, "success");
  closeHostUpload();
  return true;
};

export const startHostUpload = (): void => {
  const modal = fileStore.hostUploadModal.value;
  if (!modal.open || !modal.filePath) return;
  const itemName = modal.item?.name || "file";
  if (modal.hostname === "all") {
    startBroadcastHostUpload(modal.filePath, modal.folderID, itemName);
    return;
  }
  const uploadPath = modal.filePath || modal.item?.path || joinPath(fileStore.currentPath.value, modal.item?.name || "");
  const uid = `fm_up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  ws.send("host/upload", {
    upload_id: uid,
    hostname: modal.hostname,
    title: modal.accountTitle || "",
    folder_id: modal.folderID || "",
    file_path: uploadPath,
  });
  showToast(`Started uploading "${itemName}" to ${getHostMeta(modal.hostname).label}`, "success");
  closeHostUpload();
};

export const closeHostUpload = (): void => {
  fileStore.hostUploadModal.value = {
    ...fileStore.hostUploadModal.value,
    open: false,
  };
};

export const initWebSocketListeners = (): (() => void) => {
  void fetchList();
  void fetchHostConfigs();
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
  return () => {
    clearToastTimeout();
    ws.off("ws/open", handleWsOpen);
  };
};
