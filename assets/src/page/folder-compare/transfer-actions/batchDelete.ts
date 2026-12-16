import { showConfirm } from "@/lib/dialog";
import type { DiffRow } from "../diff";
import { deletePaneEntry } from "../transferService";
import type { TransferStateAccess } from "./types";

async function confirmBatchDelete(selectedCount: number, rows: DiffRow[]) {
  const leftCount = rows.filter((r) => !!r.left).length;
  const rightCount = rows.filter((r) => !!r.right).length;
  return showConfirm({
    title: `Delete ${selectedCount} Selected Row(s)?`,
    message: `This will permanently delete ${leftCount} item(s) on Left and ${rightCount} item(s) on Right.`,
    confirmText: "Delete Permanently",
    variant: "danger",
  });
}

async function deleteSelectedRows(s: TransferStateAccess, rows: DiffRow[]) {
  const lSrc = s.leftSource();
  const lCur = s.currentFolder("left");
  const rSrc = s.rightSource();
  const rCur = s.currentFolder("right");
  let deleted = 0;
  let failed = 0;
  for (const r of rows) {
    if (r.left) {
      if (await deletePaneEntry(lSrc, lCur.id, r.left)) deleted++;
      else failed++;
    }
    if (r.right) {
      if (await deletePaneEntry(rSrc, rCur.id, r.right)) deleted++;
      else failed++;
    }
  }
  return { deleted, failed };
}

export async function executeBatchDelete(s: TransferStateAccess) {
  const sel = s.selectedKeys();
  if (sel.size === 0) return;
  const rows = s.diffRows().filter((r) => sel.has(r.key));
  if (!(await confirmBatchDelete(sel.size, rows))) return;
  const { deleted, failed } = await deleteSelectedRows(s, rows);
  s.setSelectedKeys(new Set<string>());
  s.showToast(
    `Deleted ${deleted} item(s)${failed > 0 ? ` (${failed} failed)` : ""}`,
    failed > 0 ? "error" : "ok"
  );
  s.refreshBoth(true);
}
