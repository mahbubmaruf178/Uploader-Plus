import ws from "@/lib/ws";
import { canDownloadToLocal, canSyncFromSource } from "@/page/video-file-manager/helpers";
import type { CloudPaneSource, PaneEntry, PaneSource } from "./diff";
import type { BreadcrumbNode } from "./persistence";

export interface TransferSingleParams {
  entry: PaneEntry;
  src: PaneSource;
  dst: PaneSource;
  srcFolder: BreadcrumbNode;
  dstFolder: BreadcrumbNode;
  dstAbs: string;
  skipIfExists?: boolean;
  move?: boolean;
  existingPeer?: PaneEntry | null;
}

export interface TransferSingleResult {
  ok: boolean;
  skipped?: boolean;
  message?: string;
  backendTaskId?: string;
  isAsyncCloudCopy?: boolean;
  syncLabel?: string;
}

export interface PaneMutationResult {
  ok: boolean;
  message?: string;
}

export async function createPaneFolder(
  src: PaneSource,
  parentFolderId: string,
  name: string
): Promise<PaneMutationResult> {
  const trimmed = name.trim();
  const res =
    src.kind === "local"
      ? await ws.request("filemanager/mkdir", { path: parentFolderId, name: trimmed })
      : await ws.request("host/createfolder", {
          hostname: src.hostname,
          title: src.title,
          parent_id: parentFolderId,
          name: trimmed,
        });
  return {
    ok: Boolean(res && res.status === "ok"),
    message: res?.message,
  };
}

export async function renamePaneEntry(
  src: PaneSource,
  currentFolderId: string,
  entry: PaneEntry,
  newName: string
): Promise<PaneMutationResult> {
  const trimmed = newName.trim();
  let res: any;
  if (src.kind === "local") {
    res = await ws.request("filemanager/rename", {
      path: currentFolderId,
      oldName: entry.name,
      newName: trimmed,
    });
  } else if (entry.isFolder) {
    res = await ws.request("host/renamefolder", {
      hostname: src.hostname,
      title: src.title,
      folder_id: entry.id,
      fld_id: entry.id,
      name: trimmed,
    });
  } else {
    res = await ws.request("host/renamefile", {
      hostname: src.hostname,
      title: src.title,
      file_id: entry.id,
      name: trimmed,
    });
  }
  return {
    ok: Boolean(res && res.status === "ok"),
    message: res?.message,
  };
}

export async function deletePaneEntry(
  src: PaneSource,
  currentFolderId: string,
  entry: PaneEntry
): Promise<boolean> {
  const res =
    src.kind === "local"
      ? await ws.request("filemanager/delete", { path: currentFolderId, name: entry.name })
      : entry.isFolder
        ? await ws.request("host/deletefolder", {
            hostname: src.hostname,
            title: src.title,
            folder_id: entry.id,
            fld_id: entry.id,
          })
        : await ws.request("host/deletefile", {
            hostname: src.hostname,
            title: src.title,
            file_id: entry.id,
            file_code: entry.id,
          });
  return Boolean(res && res.status === "ok");
}

async function transferLocalToLocal(
  params: TransferSingleParams,
  skipExisting: boolean
): Promise<TransferSingleResult> {
  const { entry, srcFolder, dstFolder, move } = params;
  const res = await ws.request("filemanager/copy", {
    src_path: srcFolder.id,
    dst_path: dstFolder.id,
    name: entry.name,
    move: !!move,
    skip_existing: skipExisting,
    track_in_uploader: true,
    src_folder_name: srcFolder.name || "Root",
    dst_folder_name: dstFolder.name || "Root",
  });
  if (res && res.status === "ok") return { ok: true, skipped: !!res.skipped };
  return { ok: false, message: res?.message || "Local copy failed" };
}

async function transferLocalToCloud(params: TransferSingleParams, dst: CloudPaneSource): Promise<TransferSingleResult> {
  const { entry, dstFolder } = params;
  if (entry.isFolder) {
    return {
      ok: false,
      message: `Open "${entry.name}" to upload files inside local folders, or select files directly.`,
    };
  }
  const res = await ws.request("host/upload", {
    hostname: dst.hostname,
    title: dst.title,
    file_path: entry.rawPath || entry.id,
    folder_id: dstFolder.id,
    folder_name: dstFolder.name || "Root",
  });
  return res && res.status === "ok"
    ? { ok: true }
    : { ok: false, message: res?.message || "Upload failed" };
}

async function transferCloudToLocal(
  params: TransferSingleParams,
  src: CloudPaneSource,
  skipExisting: boolean
): Promise<TransferSingleResult> {
  const { entry, srcFolder, dstFolder, dstAbs } = params;
  if (entry.isFolder) {
    return { ok: false, message: `Open "${entry.name}" to download files from cloud folders.` };
  }
  if (!canDownloadToLocal(src.hostname)) {
    return { ok: false, message: `${src.hostname} does not allow direct file downloads.` };
  }
  const res = await ws.request("host/download-to-local", {
    hostname: src.hostname,
    title: src.title,
    file_id: entry.id,
    file_name: entry.name,
    file_size: entry.size || 0,
    download_url: entry.downloadUrl || "",
    dest_dir: dstAbs || "",
    force: !skipExisting,
    track_in_uploader: true,
    src_folder_name: srcFolder.name || "Root",
    dst_folder_name: dstFolder.name || "Root",
  });
  if (res && res.status === "exists") return { ok: true, skipped: true };
  if (res && res.status === "ok") return { ok: true };
  return { ok: false, message: res?.message || "Download failed" };
}

function buildCopyFolderPayload(
  params: TransferSingleParams,
  src: CloudPaneSource,
  dst: CloudPaneSource,
  skipExisting: boolean
) {
  const { entry, dstFolder, move } = params;
  return {
    mode: move ? "move" : "copy",
    src_hostname: src.hostname,
    src_title: src.title,
    src_folder_id: entry.id,
    src_folder_name: entry.name,
    dst_hostname: dst.hostname,
    dst_title: dst.title,
    dst_folder_id: dstFolder.id,
    dst_folder_name: dstFolder.name || "Root",
    compare_mode: "ignore_existing",
    skip_existing: skipExisting,
    delete_mode: "never",
    transfers: 4,
    checkers: 4,
  };
}

async function transferCloudFolder(
  params: TransferSingleParams,
  src: CloudPaneSource,
  dst: CloudPaneSource,
  skipExisting: boolean
): Promise<TransferSingleResult> {
  const { entry } = params;
  if (!canSyncFromSource(src.hostname)) {
    return { ok: false, message: `${src.hostname} cannot be used as a folder sync source.` };
  }
  const res = await ws.request("host/copyfolder", buildCopyFolderPayload(params, src, dst, skipExisting));
  if (res && res.status === "ok") {
    return {
      ok: true,
      backendTaskId: res.task_id ? String(res.task_id) : undefined,
      isAsyncCloudCopy: true,
      syncLabel: `Syncing folder "${entry.name}" (${src.hostname} → ${dst.hostname})`,
    };
  }
  return { ok: false, message: res?.message || "Folder copy failed" };
}

async function transferCloudFile(
  params: TransferSingleParams,
  src: CloudPaneSource,
  dst: CloudPaneSource
): Promise<TransferSingleResult> {
  const { entry, srcFolder, dstFolder, move } = params;
  const res = await ws.request("host/copyfile", {
    mode: move ? "move" : "copy",
    src_hostname: src.hostname,
    src_title: src.title,
    src_folder_name: srcFolder.name || "Root",
    file_id: entry.id,
    file_name: entry.name,
    file_size: entry.size || 0,
    download_url: entry.downloadUrl || "",
    dst_hostname: dst.hostname,
    dst_title: dst.title,
    dst_folder_id: dstFolder.id,
    dst_folder_name: dstFolder.name || "Root",
  });
  return res && res.status === "ok"
    ? { ok: true }
    : { ok: false, message: res?.message || "Cloud copy failed" };
}

export async function transferSingleEntry(
  params: TransferSingleParams
): Promise<TransferSingleResult> {
  const skipExisting = params.skipIfExists ?? true;
  if (skipExisting && params.existingPeer && !params.entry.isFolder) {
    return { ok: true, skipped: true };
  }
  if (params.src.kind === "local" && params.dst.kind === "local") {
    return transferLocalToLocal(params, skipExisting);
  }
  if (params.src.kind === "local" && params.dst.kind === "cloud") {
    return transferLocalToCloud(params, params.dst);
  }
  if (params.src.kind === "cloud" && params.dst.kind === "local") {
    return transferCloudToLocal(params, params.src, skipExisting);
  }
  if (params.src.kind === "cloud" && params.dst.kind === "cloud") {
    return params.entry.isFolder
      ? transferCloudFolder(params, params.src, params.dst, skipExisting)
      : transferCloudFile(params, params.src, params.dst);
  }
  return { ok: false, message: "Unsupported pane combination" };
}
