import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import { batch } from "@/lib/signal";
import ws from "@/lib/ws";
import { setSharedClipboard } from "@/page/video-file-manager/signals";
import { getHostMeta, getHostProviders } from "../../helpers";
import { actions, fileStore, type HostUploadModalState } from "../../signals";
import type { RemoteFolderOption } from "./types";

function mapFolderEntry(f: any): RemoteFolderOption {
  return {
    id: String(f.fld_id ?? f.id ?? f.code ?? ""),
    name: f.name || f.title || "Folder",
  };
}

export function parseRemoteFolders(data: any): RemoteFolderOption[] {
  if (!data || data.status !== "ok") return [];
  if (Array.isArray(data.list)) {
    return data.list
      .filter((f: any) => f?.type === "folder")
      .map(mapFolderEntry)
      .filter((f: RemoteFolderOption) => Boolean(f.id));
  }
  if (Array.isArray(data.data?.result?.folders)) {
    return data.data.result.folders.map(mapFolderEntry);
  }
  return [];
}

function subscribeRemoteFolders(
  hostname: string,
  accountTitle: string,
  onDone: (folders: RemoteFolderOption[]) => void
): () => void {
  let cancelled = false;
  const handler = (data: any) => {
    if (!cancelled) onDone(parseRemoteFolders(data));
  };
  ws.on(`host/${hostname}-files`, handler);
  ws.send(`host/${hostname}-files`, { title: accountTitle, folder_id: "", no_cache: false });
  return () => {
    cancelled = true;
    ws.off(`host/${hostname}-files`, handler);
  };
}

export function useRemoteFolders(modal: () => HostUploadModalState) {
  const [folders, setFolders] = createSignal<RemoteFolderOption[]>([]);
  const [loading, setLoading] = createSignal(false);
  createEffect(() => {
    const { open, item, hostname, accountTitle } = modal();
    setFolders([]);
    if (!open || !item || hostname === "all" || !hostname) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeRemoteFolders(hostname, accountTitle || "", (list) => {
      setLoading(false);
      setFolders(list);
    });
    onCleanup(unsub);
  });
  return { folders, loading, clear: () => setFolders([]) };
}

export function changeUploadHost(newHost: string, clearFolders: () => void): void {
  const newMeta = getHostMeta(newHost);
  const accounts = fileStore.hostConfigs.value?.[newHost]?.upload || [];
  const defaultAcc = accounts[0]?.title || "";
  const now = new Date().toLocaleTimeString();
  clearFolders();
  batch(() => {
    fileStore.hostUploadModal.value = {
      ...fileStore.hostUploadModal.value,
      hostname: newHost,
      accountTitle: defaultAcc,
      folderID: "",
    };
    const suffix = defaultAcc ? ` (${defaultAcc})` : "";
    actions.appendUploadLogs(`[${now}] [CONFIG] Changed target host to ${newMeta.label.toUpperCase()}${suffix}`);
  });
}

export function changeUploadAccount(newAcc: string, clearFolders: () => void): void {
  const now = new Date().toLocaleTimeString();
  clearFolders();
  batch(() => {
    fileStore.hostUploadModal.value = { ...fileStore.hostUploadModal.value, accountTitle: newAcc, folderID: "" };
    actions.appendUploadLogs(`[${now}] [CONFIG] Selected account: ${newAcc || "Default"}`);
  });
}

export function updateUploadFolder(val: string): void {
  fileStore.hostUploadModal.value = { ...fileStore.hostUploadModal.value, folderID: val };
}

export function copyItemForCloudPaste(): void {
  const m = fileStore.hostUploadModal.value;
  if (!m.item) return;
  setSharedClipboard({
    mode: "copy",
    srcHostname: "local",
    srcAccountTitle: "Local Disk",
    fileId: m.filePath || m.item.path,
    fileName: m.item.name,
    fileSize: m.item.size,
    item: m.item,
  });
  actions.closeHostUpload();
  actions.showToast(`Copied "${m.item.name}" — Open Cloud Files and click Paste into any folder!`, "success");
}

export function useHostUploadMeta() {
  const modal = () => fileStore.hostUploadModal.value;
  const hostMeta = createMemo(() => getHostMeta(modal().hostname));
  const providerAccounts = createMemo(
    () => fileStore.hostConfigs.value?.[modal().hostname]?.upload || []
  );
  const selectableProviders = createMemo(() =>
    fileStore.configuredProviders.value.length > 0 ? fileStore.configuredProviders.value : getHostProviders()
  );
  return { modal, hostMeta, providerAccounts, selectableProviders };
}
