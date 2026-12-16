import { createEffect, createMemo } from "solid-js";
import { buildDiffRows, type DiffRow } from "./diff";
import { filterDiffRows } from "./compareHelpers";
import { createPaneItemOps, createPaneNavigation } from "./paneActions";
import { createTransferActions } from "./transferActions";
import type { CompareState } from "./compareState";
import type { PaneSide } from "./types";

function pruneStaleSelections(prev: Set<string>, validKeys: Set<string>): Set<string> {
  let changed = false;
  const next = new Set<string>();
  for (const k of prev) {
    if (validKeys.has(k)) next.add(k);
    else changed = true;
  }
  return changed ? next : prev;
}

export function createDiffAndSelection(s: CompareState) {
  const cloudAccountOptions = createMemo(() =>
    s.accountOptions().filter((o) => o.source.kind === "cloud")
  );
  const diffResult = createMemo(() => buildDiffRows(s.leftEntries(), s.rightEntries()));
  const visibleRows = createMemo(() =>
    filterDiffRows(diffResult().rows, s.diffFilter(), s.searchQuery())
  );
  createEffect(() => {
    const keys = new Set(diffResult().rows.map((r) => r.key));
    s.setSelectedKeys((prev) => pruneStaleSelections(prev, keys));
  });
  const toggleSelectKey = (key: string) =>
    s.setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const selectByPredicate = (pred: (r: DiffRow) => boolean) =>
    s.setSelectedKeys(new Set(visibleRows().filter(pred).map((r) => r.key)));

  return { cloudAccountOptions, diffResult, visibleRows, toggleSelectKey, selectByPredicate };
}

export function composePaneActions(
  s: CompareState,
  loadPane: (side: PaneSide, noCache?: boolean) => Promise<void>,
  refreshBoth: (noCache?: boolean) => void,
  sel: ReturnType<typeof createDiffAndSelection>
) {
  const paneAccess = {
    accountOptions: s.accountOptions, leftSource: s.leftSource, setLeftSource: s.setLeftSource,
    rightSource: s.rightSource, setRightSource: s.setRightSource, leftStack: s.leftStack,
    setLeftStack: s.setLeftStack, rightStack: s.rightStack, setRightStack: s.setRightStack,
    lockstep: s.lockstep, setSelectedKeys: s.setSelectedKeys, loadPane, showToast: s.showToast,
  };
  const nav = createPaneNavigation(paneAccess);
  const itemOps = createPaneItemOps(paneAccess, nav.currentFolder);
  const transfers = createTransferActions({
    leftSource: s.leftSource, rightSource: s.rightSource, leftAbsPath: s.leftAbsPath,
    rightAbsPath: s.rightAbsPath, currentFolder: nav.currentFolder,
    diffRows: () => sel.diffResult().rows, selectedKeys: s.selectedKeys,
    setSelectedKeys: s.setSelectedKeys, setBusyRowKey: s.setBusyRowKey, banner: s.banner,
    setBanner: s.setBanner, cloudAccountOptions: sel.cloudAccountOptions,
    setSyncModalConfig: s.setSyncModalConfig, loadPane, refreshBoth,
    scheduleDelayedRefresh: s.scheduleDelayedRefresh, showToast: s.showToast,
  });
  return { ...nav, ...itemOps, ...transfers };
}
