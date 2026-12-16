import ws from "@/lib/ws";
import { canSyncFromSource } from "@/page/video-file-manager/helpers";
import type { PaneSource } from "../diff";
import { sourceToValue } from "../persistence";
import type { AccountOption } from "../types";
import type { BatchCancelRef, TransferDirection, TransferStateAccess } from "./types";

function buildModalConfig(s: TransferStateAccess, dir: TransferDirection, clouds: AccountOption[], src: PaneSource, dst: PaneSource) {
  const srcFld = s.currentFolder(dir === "ltr" ? "left" : "right");
  const dstFld = s.currentFolder(dir === "ltr" ? "right" : "left");
  const resolvedSrc = clouds.find((c) => c.value === sourceToValue(src)) || clouds[0];
  const resolvedDst =
    clouds.find((c) => c.value === sourceToValue(dst)) ||
    clouds.find((c) => c.value !== resolvedSrc.value) ||
    clouds[0];
  return {
    direction: dir,
    srcAccountVal: resolvedSrc.value,
    srcFolderId: srcFld.id,
    srcFolderName: srcFld.id ? srcFld.name : "",
    dstAccountVal: resolvedDst.value,
    dstFolderId: dstFld.id,
    dstCurrentFolder: dstFld,
  };
}

export function openSyncModalAction(
  s: TransferStateAccess,
  dir: TransferDirection,
  onFallbackBatch: (dir: TransferDirection, skipIfExists: boolean) => Promise<void>
) {
  const src = dir === "ltr" ? s.leftSource() : s.rightSource();
  const dst = dir === "ltr" ? s.rightSource() : s.leftSource();
  if (!(src.kind === "cloud" && dst.kind === "cloud" && canSyncFromSource(src.hostname))) {
    void onFallbackBatch(dir, true);
    return;
  }
  const clouds = s.cloudAccountOptions();
  if (clouds.length === 0) {
    s.showToast("Add at least one cloud account in Host Manager first.", "info");
    return;
  }
  s.setSyncModalConfig(buildModalConfig(s, dir, clouds, src, dst));
}

export async function cancelActiveBannerAction(s: TransferStateAccess, cancelRef: BatchCancelRef) {
  const cur = s.banner();
  if (!cur) return;
  if (cur.kind === "batch") {
    cancelRef.canceled = true;
    return;
  }
  if (cur.taskId) {
    try {
      await ws.request("host/copyfolder-cancel", { task_id: cur.taskId });
    } catch {
      // Ignore cancel errors when banner task already ended
    }
  }
}
