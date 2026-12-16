import { setSharedClipboard } from "@/page/video-file-manager/signals";
import { joinPath } from "../../helpers";
import { actions, fileStore, type LocalFileEntry } from "../../signals";

export function triggerBatchHostUpload(
  items: LocalFileEntry[],
  providerId: string,
  accountTitle = ""
): void {
  if (items.length === 1) {
    actions.openHostUpload(items[0], providerId, accountTitle);
    return;
  }
  actions.batchUploadToHost(providerId, accountTitle);
}

export function getCopyButtonTitle(fileCount: number): string {
  if (fileCount > 1) {
    return "Select 1 file to copy to Cloud (use Upload to Host for multiple files)";
  }
  if (fileCount === 0) {
    return "Select a file (folders cannot be copied to clipboard)";
  }
  return "Copy selected file to clipboard — paste into any folder on Cloud Files";
}

export function copySelectedFileToCloud(items: LocalFileEntry[]): void {
  if (items.length === 0) {
    actions.showToast("No files selected to copy", "warning");
    return;
  }
  if (items.length > 1) {
    actions.showToast(
      "Clipboard supports 1 file at a time — select 1 file to copy, or use Upload to Host for batch uploads",
      "warning"
    );
    return;
  }
  const first = items[0];
  const fullPath = first.path || joinPath(fileStore.currentPath.value, first.name);
  setSharedClipboard({
    mode: "copy",
    srcHostname: "local",
    srcAccountTitle: "Local Disk",
    fileId: fullPath,
    fileName: first.name,
    fileSize: first.size,
    item: first,
  });
  actions.showToast(
    `Copied "${first.name}" — Open Cloud Files and click Paste into any folder!`,
    "success"
  );
}
