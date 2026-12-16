import { showAlert } from "@/lib/dialog";
import type { DiffRow } from "../diff";
import { transferSingleEntry, type TransferSingleResult } from "../transferService";
import { buildTransferContext } from "./context";
import type { TransferDirection, TransferStateAccess } from "./types";

function notifyRowSuccess(
  s: TransferStateAccess,
  dir: TransferDirection,
  name: string,
  result: TransferSingleResult
) {
  if (result.isAsyncCloudCopy && result.backendTaskId) {
    s.setBanner({
      kind: "sync",
      taskId: result.backendTaskId,
      label: result.syncLabel || `Syncing folder "${name}"`,
      detail: "Scanning & transferring...",
      percent: 0,
      done: 0,
      total: 0,
    });
  }
  s.showToast(`Started transfer of "${name}" ${dir === "ltr" ? "→ Right" : "← Left"}`, "ok");
  s.scheduleDelayedRefresh(() => void s.loadPane(dir === "ltr" ? "right" : "left", true), 1200);
}

export async function executeRowTransfer(
  s: TransferStateAccess,
  row: DiffRow,
  dir: TransferDirection
) {
  const entry = dir === "ltr" ? row.left : row.right;
  if (!entry) return;
  s.setBusyRowKey(row.key);
  try {
    const result = await transferSingleEntry({
      entry,
      ...buildTransferContext(s, dir),
      skipIfExists: true,
      existingPeer: dir === "ltr" ? row.right : row.left,
    });
    if (result.skipped) {
      s.showToast(`Skipped "${entry.name}" (already exists on destination)`, "info");
    } else if (result.ok) {
      notifyRowSuccess(s, dir, entry.name, result);
    } else {
      await showAlert({
        title: "Transfer Failed",
        message: result.message || `Could not transfer "${entry.name}"`,
        variant: "error",
      });
    }
  } finally {
    s.setBusyRowKey(null);
  }
}
