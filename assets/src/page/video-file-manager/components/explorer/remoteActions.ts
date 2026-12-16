import { showAlert, showConfirm, showPrompt } from "@/lib/dialog";
import ws from "@/lib/ws";
import { resolveItemID, resolveItemName, resolveItemShareURL, type RemoteItem } from "../../helpers";
import type { ClipboardItem, CloudAccountEntry } from "../../signals";
import type { CopyStatus, ExplorerAccountCtx, ShareMode } from "./types";

export async function promptCreateFolder(ctx: ExplorerAccountCtx, setLoading: (v: boolean) => void): Promise<void> {
  const name = await showPrompt({
    title: "Create New Folder",
    message: "Enter a name for the new remote folder:",
    placeholder: "New folder name...",
    confirmText: "Create Folder",
  });
  if (!name) return;
  setLoading(true);
  ws.send(`host/${ctx.hostname}-createfolder`, { title: ctx.accountTitle, parent_id: ctx.currentFldID, name });
}

export async function confirmDeleteRemoteItem(
  ctx: ExplorerAccountCtx,
  item: RemoteItem,
  setLoading: (v: boolean) => void
): Promise<void> {
  const label = item.name || item.title || item.file_code;
  const isFolder = item._type === "folder";
  const ok = await showConfirm({
    title: isFolder ? "Delete Remote Folder" : "Delete Remote File",
    message: `Are you sure you want to permanently delete "${label}"?`,
    confirmText: "Delete",
    variant: "danger",
  });
  if (!ok) return;
  setLoading(true);
  const id = resolveItemID(item);
  const payload = isFolder ? { title: ctx.accountTitle, folder_id: id, fld_id: id } : { title: ctx.accountTitle, file_id: id };
  ws.send(isFolder ? `host/${ctx.hostname}-deletefolder` : `host/${ctx.hostname}-deletefile`, payload);
}

async function deleteOneRemoteTarget(ctx: ExplorerAccountCtx, item: RemoteItem): Promise<string | null> {
  const isFolder = item._type === "folder";
  const route = isFolder ? `host/${ctx.hostname}-deletefolder` : `host/${ctx.hostname}-deletefile`;
  const id = resolveItemID(item);
  const payload = isFolder ? { title: ctx.accountTitle, folder_id: id, fld_id: id } : { title: ctx.accountTitle, file_id: id };
  const res = await ws.request(route, payload, 20000);
  return res?.status === "ok" ? null : res?.message || "Delete failed";
}

export async function runBatchDelete(
  ctx: ExplorerAccountCtx,
  targets: RemoteItem[]
): Promise<{ deletedCount: number; failedCount: number; firstErr: string }> {
  let deletedCount = 0;
  let failedCount = 0;
  let firstErr = "";
  for (const item of targets) {
    const err = await deleteOneRemoteTarget(ctx, item);
    if (!err) deletedCount++;
    else {
      failedCount++;
      if (!firstErr) firstErr = err;
    }
  }
  return { deletedCount, failedCount, firstErr };
}

export function buildClipboardEntry(
  ctx: ExplorerAccountCtx,
  item: RemoteItem,
  mode: "cut" | "copy"
): { clip: ClipboardItem; toast: string; clipText: string } {
  const fileId = resolveItemID(item);
  const fileName = resolveItemName(item);
  const downloadUrl = resolveItemShareURL(ctx.hostname, item);
  const isFolder = mode === "copy" && item._type === "folder";
  const clip: ClipboardItem = {
    mode,
    srcHostname: ctx.hostname,
    srcAccountTitle: ctx.accountTitle,
    srcFolderName: ctx.currentFldName,
    ...(mode === "copy" ? { isFolder } : {}),
    fileId,
    fileName,
    downloadUrl,
    item,
  };
  const toast = isFolder
    ? `Copied folder "${fileName}" — switch to target host/folder and click Paste to sync`
    : `${mode === "cut" ? "Cut" : "Copied"} "${fileName}" — switch folder or host account and click Paste`;
  return { clip, toast, clipText: mode === "cut" ? fileId : downloadUrl || fileName };
}

export function sendPasteFolder(
  ctx: ExplorerAccountCtx,
  clip: ClipboardItem,
  targetFolderID: string,
  targetFolderName: string
): CopyStatus {
  const fileName = clip.fileName || resolveItemName(clip.item);
  const srcHost = clip.srcHostname || ctx.hostname;
  ws.send("host/copyfolder", {
    mode: "copy",
    compare_mode: "size_mtime",
    delete_mode: "never",
    skip_existing: true,
    src_hostname: srcHost,
    src_title: clip.srcAccountTitle ?? ctx.accountTitle,
    src_folder_id: clip.fileId || resolveItemID(clip.item),
    src_folder_name: fileName,
    dst_hostname: ctx.hostname,
    dst_title: ctx.accountTitle,
    dst_folder_id: targetFolderID || "",
    dst_folder_name: targetFolderName || "Root",
  });
  return { text: `Copying folder "${fileName}" (${srcHost} → ${ctx.accountTitle || ctx.hostname})...`, pct: 5 };
}

export function sendPasteFile(
  ctx: ExplorerAccountCtx,
  clip: ClipboardItem,
  targetFolderID: string,
  targetFolderName: string
): CopyStatus {
  const fileName = clip.fileName || resolveItemName(clip.item);
  const srcHost = clip.srcHostname || ctx.hostname;
  const isLocal = srcHost === "local";
  ws.send("host/copyfile", {
    mode: clip.mode || "copy",
    src_hostname: srcHost,
    src_title: clip.srcAccountTitle ?? (isLocal ? "Local Disk" : ctx.accountTitle),
    src_folder_name: clip.srcFolderName || "",
    file_id: clip.fileId || resolveItemID(clip.item),
    file_name: fileName,
    download_url: clip.downloadUrl || (isLocal ? "" : resolveItemShareURL(srcHost, clip.item)),
    dst_hostname: ctx.hostname,
    dst_title: ctx.accountTitle,
    dst_folder_id: targetFolderID || "",
    dst_folder_name: targetFolderName || "Root",
  });
  const verb = clip.mode === "cut" ? "Moving" : "Copying";
  return { text: `${verb} "${fileName}" (${isLocal ? "Local File" : srcHost} → ${ctx.accountTitle || ctx.hostname})...`, pct: 5 };
}

export function sendCopyFolderToHost(ctx: ExplorerAccountCtx, item: RemoteItem, target: CloudAccountEntry): CopyStatus {
  const fileId = resolveItemID(item);
  const fileName = resolveItemName(item);
  ws.send("host/copyfolder", {
    mode: "copy",
    compare_mode: "size_mtime",
    delete_mode: "never",
    skip_existing: true,
    src_hostname: ctx.hostname,
    src_title: ctx.accountTitle,
    src_folder_id: fileId,
    src_folder_name: fileName,
    dst_hostname: target.hostname,
    dst_title: target.title || "",
    dst_folder_id: "",
    dst_folder_name: "Root",
  });
  return { text: `Copying folder "${fileName}" (${ctx.hostname} → ${target.serviceName || target.hostname})...`, pct: 5 };
}

export function sendCopyFileToHost(ctx: ExplorerAccountCtx, item: RemoteItem, target: CloudAccountEntry): CopyStatus {
  const fileId = resolveItemID(item);
  const fileName = resolveItemName(item);
  ws.send("host/copyfile", {
    mode: "copy",
    src_hostname: ctx.hostname,
    src_title: ctx.accountTitle,
    src_folder_name: ctx.currentFldName,
    file_id: fileId,
    file_name: fileName,
    download_url: resolveItemShareURL(ctx.hostname, item),
    dst_hostname: target.hostname,
    dst_title: target.title || "",
    dst_folder_id: "",
    dst_folder_name: "Root",
  });
  return { text: `Copying "${fileName}" (${ctx.hostname} → ${target.serviceName || target.hostname})...`, pct: 5 };
}

export function requestDownloadToLocal(ctx: ExplorerAccountCtx, item: RemoteItem, force = false): Promise<any> {
  return ws.request(
    "host/download-to-local",
    {
      hostname: ctx.hostname,
      title: ctx.accountTitle,
      file_id: resolveItemID(item),
      file_name: resolveItemName(item),
      download_url: resolveItemShareURL(ctx.hostname, item),
      ...(force ? { force: true } : {}),
    },
    45000
  );
}

export async function handleDownloadResponse(
  res: any,
  ctx: ExplorerAccountCtx,
  item: RemoteItem,
  showToast: (msg: string) => void
): Promise<void> {
  const fileName = resolveItemName(item);
  if (res?.status === "ok") {
    showToast(res.message || `Queued "${fileName}" in Download Manager`);
    return;
  }
  if (res?.status === "exists") {
    const overwrite = await showConfirm({
      title: "File Already Exists",
      message: `"${fileName}" already exists in your Downloads folder. Re-download and overwrite it?`,
      confirmText: "Overwrite & Download",
      variant: "warning",
    });
    if (!overwrite) return;
    const retry = await requestDownloadToLocal(ctx, item, true);
    if (retry?.status === "ok") showToast(retry.message || `Queued "${fileName}" in Download Manager`);
    else void showAlert({ title: "Download Failed", message: retry?.message || "Failed to enqueue download", variant: "error" });
    return;
  }
  const errMsg = res?.message || "Failed to start download";
  const title = /not supported/i.test(errMsg) ? "Cloud Download Not Supported" : "Cloud Download Failed";
  void showAlert({ title, message: errMsg, variant: "error" });
}

export async function downloadRemoteFileToLocal(
  ctx: ExplorerAccountCtx,
  item: RemoteItem,
  showToast: (msg: string) => void
): Promise<void> {
  if (!item || item._type === "folder") return;
  showToast(`Sending "${resolveItemName(item)}" to Download Manager...`);
  try {
    const res = await requestDownloadToLocal(ctx, item, false);
    await handleDownloadResponse(res, ctx, item, showToast);
  } catch (err: any) {
    void showAlert({
      title: "Download Failed",
      message: err?.message || "Failed to send file to Download Manager",
      variant: "error",
    });
  }
}

export function runShareAction(
  hostname: string,
  mode: ShareMode,
  item: RemoteItem,
  showToast: (msg: string) => void,
  openPreview: (item: RemoteItem) => void
): void {
  const url = resolveItemShareURL(hostname, item);
  const hasHttpUrl = /^https?:\/\//i.test(url);
  if (mode === "id") {
    const id = resolveItemID(item);
    void navigator.clipboard?.writeText(id);
    showToast(`Copied ID: ${id}`);
    return;
  }
  if (mode === "open") {
    if (hasHttpUrl) window.open(url, "_blank", "noopener,noreferrer");
    else openPreview(item);
    return;
  }
  if (!hasHttpUrl) {
    showToast(mode === "link" ? "No shareable link available for this item" : "No embed URL available for this item");
    return;
  }
  const text = mode === "embed" ? `<iframe src="${url}" width="640" height="360" frameborder="0" allowfullscreen></iframe>` : url;
  void navigator.clipboard?.writeText(text);
  showToast(mode === "embed" ? "Embed HTML copied to clipboard" : "Share link copied to clipboard");
}
