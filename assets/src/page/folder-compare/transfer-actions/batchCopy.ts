import { showAlert } from "@/lib/dialog";
import { isRowEligibleForCopy, type CompareStrategy, type DiffRow } from "../diff";
import { transferSingleEntry, type TransferSingleResult } from "../transferService";
import { buildTransferContext } from "./context";
import type { BatchCancelRef, TransferDirection, TransferStateAccess } from "./types";

interface BatchStats {
  started: number;
  skipped: number;
  failed: number;
  errors: string[];
}

function resolveBatchTargets(s: TransferStateAccess, dir: TransferDirection): DiffRow[] {
  const selected = s.selectedKeys();
  const strategy: CompareStrategy = "ignore_existing";
  const rows = s.diffRows();
  if (selected.size > 0) {
    return rows.filter((r) => selected.has(r.key) && (dir === "ltr" ? !!r.left : !!r.right));
  }
  return rows.filter((r) => isRowEligibleForCopy(r, dir, strategy) && !r.isFolder);
}

function recordBatchResult(stats: BatchStats, name: string, res: TransferSingleResult) {
  if (res.skipped) stats.skipped++;
  else if (res.ok) stats.started++;
  else {
    stats.failed++;
    if (res.message) stats.errors.push(`${name}: ${res.message}`);
  }
}

async function processBatchItem(
  s: TransferStateAccess,
  dir: TransferDirection,
  row: DiffRow,
  index: number,
  total: number,
  label: string,
  skipIfExists: boolean,
  stats: BatchStats
) {
  const entry = dir === "ltr" ? row.left! : row.right!;
  s.setBanner({
    kind: "batch",
    label,
    detail: `${index + 1}/${total} · ${entry.name}`,
    percent: Math.round(((index + 1) / total) * 100),
    done: index + 1,
    total,
  });
  const res = await transferSingleEntry({
    entry,
    ...buildTransferContext(s, dir),
    skipIfExists,
    existingPeer: dir === "ltr" ? row.right : row.left,
  });
  recordBatchResult(stats, entry.name, res);
}

async function runBatchLoop(
  s: TransferStateAccess,
  dir: TransferDirection,
  targets: DiffRow[],
  skipIfExists: boolean,
  cancelRef: BatchCancelRef
): Promise<BatchStats> {
  const stats: BatchStats = { started: 0, skipped: 0, failed: 0, errors: [] };
  const label = `Copying ${targets.length} item(s) ${dir === "ltr" ? "Left → Right" : "Right → Left"}`;
  for (let i = 0; i < targets.length; i++) {
    if (cancelRef.canceled) break;
    await processBatchItem(s, dir, targets[i], i, targets.length, label, skipIfExists, stats);
  }
  return stats;
}

async function finalizeBatchCopy(
  s: TransferStateAccess,
  total: number,
  stats: BatchStats,
  canceled: boolean
) {
  s.setBanner(null);
  s.setSelectedKeys(new Set<string>());
  const skippedSuffix = stats.skipped > 0 ? `, skipped ${stats.skipped} existing` : "";
  const failedSuffix = stats.failed > 0 ? `, ${stats.failed} failed` : "";
  const msg = canceled
    ? `Canceled after ${stats.started} transferred, ${stats.skipped} skipped`
    : `Queued/copied ${stats.started} item(s)${skippedSuffix}${failedSuffix}`;
  s.showToast(msg, stats.failed > 0 ? "error" : "ok");
  if (stats.errors.length > 0 && stats.failed === total) {
    await showAlert({ title: "Transfer Issues", message: stats.errors.slice(0, 5).join("\n"), variant: "error" });
  }
  s.scheduleDelayedRefresh(() => s.refreshBoth(true), 1200);
}

export async function executeBatchCopy(
  s: TransferStateAccess,
  dir: TransferDirection,
  skipIfExists: boolean,
  cancelRef: BatchCancelRef
) {
  const targets = resolveBatchTargets(s, dir);
  if (targets.length === 0) {
    const emptyMsg = dir === "ltr" ? "No eligible Left files to copy to Right." : "No eligible Right files to copy to Left.";
    s.showToast(emptyMsg, "info");
    return;
  }
  cancelRef.canceled = false;
  const stats = await runBatchLoop(s, dir, targets, skipIfExists, cancelRef);
  await finalizeBatchCopy(s, targets.length, stats, cancelRef.canceled);
}
