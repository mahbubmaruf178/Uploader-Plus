import { showAlert } from "@/lib/dialog";
import ws from "@/lib/ws";
import { formatSpeed } from "../../helpers";
import type { ClipboardItem } from "../../signals";
import type { CopyStatus } from "./types";

export interface ExplorerWsCallbacks {
  hostname: string;
  batchDeleting: () => boolean;
  getClipboard: () => ClipboardItem | null;
  clearClipboard: () => void;
  setCopyStatus: (status: CopyStatus | null) => void;
  setActiveFolderTaskId: (id: string | null) => void;
  setLoading: (val: boolean) => void;
  setError: (err: string | null) => void;
  showToast: (msg: string) => void;
  reload: () => void;
}

export function formatCopyProgress(data: any): CopyStatus {
  const pct = Number(data?.percent || 0).toFixed(1);
  const rawSpeed = data?.speed ?? null;
  const speedBps = rawSpeed !== null ? Number(rawSpeed) : data?.speed_mbps ? Number(data.speed_mbps) * 1024 * 1024 : 0;
  const fmtSpeed = formatSpeed(speedBps);
  const speedSuffix = fmtSpeed ? ` (${fmtSpeed})` : "";
  const verb = data?.mode === "cut" ? "Moving" : "Copying";
  const text = `${verb} "${data?.file_name || "file"}" (${data?.src_hostname} → ${data?.dst_hostname}) — ${pct}%${speedSuffix}`;
  return { text, pct: Number(data?.percent || 0) };
}

function buildFolderStatusExtras(data: any): string {
  const skipped = Number(data?.skipped_files || 0);
  const deleted = Number(data?.deleted_files || 0);
  const skipPart = skipped > 0 ? `, ${skipped} skipped` : "";
  const delPart = deleted > 0 ? `, ${deleted} deleted` : "";
  const speedPart = data?.speed_bps > 0 ? ` (${formatSpeed(data.speed_bps)})` : "";
  return `${skipPart}${delPart}) ${Number(data?.percent || 0).toFixed(1)}%${speedPart}`;
}

export function formatCopyFolderProgress(data: any): CopyStatus {
  const done = Number(data?.completed_files || 0) + Number(data?.updated_files || 0);
  const total = Number(data?.total_files || 0);
  const phase = data?.phase ? `[${String(data.phase).toUpperCase()}] ` : "";
  const activeCount = Array.isArray(data?.active_transfers) ? data.active_transfers.length : 0;
  const curFile = activeCount > 1 ? ` — ${activeCount} active transfers` : data?.current_file ? ` — ${data.current_file}` : "";
  const text = `${phase}"${data?.folder_name || "folder"}" (${done}/${total}${buildFolderStatusExtras(data)}${curFile}`;
  return { text, pct: Number(data?.percent || 0) };
}

export function handleCopyDone(data: any, cb: ExplorerWsCallbacks): void {
  cb.setCopyStatus(null);
  if (data?.status === "error") {
    cb.setError(data.message || "Cross-host copy failed");
    cb.showToast(`Copy failed: ${data.message || "Unknown error"}`);
    return;
  }
  if (data?.status === "cancelled") {
    cb.showToast(data?.message || "Transfer canceled");
    return;
  }
  if ((data?.mode === "cut" || data?.mode === "move") && !data?.warning && cb.getClipboard()?.mode === "cut") {
    cb.clearClipboard();
  }
  cb.showToast(data?.message || "File copied successfully");
  cb.reload();
}

export function handleCopyFolderDone(data: any, cb: ExplorerWsCallbacks): void {
  if (data?.started || data?.dry_run) return;
  cb.setCopyStatus(null);
  cb.setActiveFolderTaskId(null);
  if (data?.status === "error") {
    cb.setError(data.message || "Folder sync failed");
    cb.showToast(`Folder sync failed: ${data.message || "Unknown error"}`);
    return;
  }
  cb.showToast(data?.message || "Folder synced successfully");
  cb.reload();
}

function makeSimpleStatusHandler(title: string, cb: ExplorerWsCallbacks, skipWhen?: () => boolean) {
  return (data: any) => {
    if (skipWhen?.()) return;
    if (data?.status === "error") {
      void showAlert({ title, message: data.message, variant: "error" });
      cb.setLoading(false);
    } else {
      cb.reload();
    }
  };
}

export function bindExplorerWsEvents(cb: ExplorerWsCallbacks): () => void {
  const h = cb.hostname;
  const onCreate = makeSimpleStatusHandler("Create Folder Failed", cb);
  const onDelete = makeSimpleStatusHandler("Delete Failed", cb, cb.batchDeleting);
  const onCopyProg = (d: any) => cb.setCopyStatus(formatCopyProgress(d));
  const onCopyDone = (d: any) => handleCopyDone(d, cb);
  const onFolderProg = (d: any) => {
    if (d?.task_id) cb.setActiveFolderTaskId(String(d.task_id));
    cb.setCopyStatus(formatCopyFolderProgress(d));
  };
  const onFolderDone = (d: any) => handleCopyFolderDone(d, cb);
  const onHostUploadDone = (d: any) => { if (String(d?.hostname || "").toLowerCase() === h.toLowerCase()) cb.reload(); };
  const pairs: Array<[string, (d: any) => void]> = [
    [`host/${h}-createfolder`, onCreate],
    [`host/${h}-deletefile`, onDelete],
    [`host/${h}-deletefolder`, onDelete],
    ["host/copy-progress", onCopyProg],
    ["host/copyfile", onCopyDone],
    ["host/copyfolder-progress", onFolderProg],
    ["host/copyfolder", onFolderDone],
    ["host/upload-complete", onHostUploadDone],
  ];
  pairs.forEach(([evt, fn]) => ws.on(evt, fn));
  return () => pairs.forEach(([evt, fn]) => ws.off(evt, fn));
}
