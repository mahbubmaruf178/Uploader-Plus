import { batch } from "solid-js";
import ws from "@/lib/ws";
import type { DialogSignals, InputSignals, TreeSignals } from "./pickerSignals";
import type { BrowseDirEntry } from "./types";

function toggleSetValue(setter: (fn: (prev: Set<string>) => Set<string>) => void, key: string, on: boolean): void {
  setter((prev) => {
    const next = new Set(prev);
    if (on) next.add(key);
    else next.delete(key);
    return next;
  });
}

async function fetchBrowseDir(path: string, showHidden: boolean, fallback = false) {
  return ws.request("settings/browse-dirs", { path, show_hidden: showHidden, fallback });
}

export async function loadNodeChildren(
  path: string,
  tree: TreeSignals,
  input: InputSignals
): Promise<BrowseDirEntry[] | null> {
  toggleSetValue(tree.setLoadingPaths, path, true);
  const res = await fetchBrowseDir(path, input.showHidden(), false);
  toggleSetValue(tree.setLoadingPaths, path, false);
  if (!res || res.status !== "ok") return null;
  const entries: BrowseDirEntry[] = Array.isArray(res.entries) ? res.entries : [];
  tree.setChildrenMap((prev) => ({ ...prev, [path]: entries }));
  return entries;
}

async function expandAncestorChain(
  ancestors: BrowseDirEntry[],
  current: string,
  currentEntries: BrowseDirEntry[],
  tree: TreeSignals,
  input: InputSignals
): Promise<void> {
  const parents = ancestors.slice(0, -1);
  const fetched = await Promise.all(parents.map((a) => fetchBrowseDir(a.path, input.showHidden(), false)));
  const updates: Record<string, BrowseDirEntry[]> = { [current]: currentEntries };
  const expanded = new Set(tree.expandedPaths());
  parents.forEach((anc, i) => {
    const res = fetched[i];
    if (res && res.status === "ok" && Array.isArray(res.entries)) updates[anc.path] = res.entries;
    expanded.add(anc.path);
  });
  expanded.add(current);
  batch(() => {
    tree.setChildrenMap((prev) => ({ ...prev, ...updates }));
    tree.setExpandedPaths(expanded);
  });
}

function applyRootMeta(tree: TreeSignals, res: Record<string, any>, current: string, input: InputSignals): void {
  batch(() => {
    tree.setRoots(Array.isArray(res.roots) ? res.roots : []);
    tree.setShortcuts(Array.isArray(res.shortcuts) ? res.shortcuts : []);
    tree.setSelectedPath(current);
    input.setPathInput(current);
  });
}

function createOpenTargetAction(tree: TreeSignals, input: InputSignals, ui: DialogSignals) {
  let navSeq = 0;
  return async (path: string, fallback = false): Promise<void> => {
    const seq = ++navSeq;
    ui.setInitializing(true);
    ui.setError("");
    const res = await fetchBrowseDir(path, input.showHidden(), fallback);
    if (seq !== navSeq) return;
    ui.setInitializing(false);
    if (!res || res.status !== "ok") {
      ui.setError(String(res?.message || "Failed to load directory"));
      return;
    }
    const current = String(res.current || "");
    applyRootMeta(tree, res, current, input);
    const entries: BrowseDirEntry[] = Array.isArray(res.entries) ? res.entries : [];
    const ancestors: BrowseDirEntry[] = Array.isArray(res.ancestors) ? res.ancestors : [];
    await expandAncestorChain(ancestors, current, entries, tree, input);
  };
}

export function createTreeActions(tree: TreeSignals, input: InputSignals, ui: DialogSignals) {
  const openAndExpandTarget = createOpenTargetAction(tree, input, ui);
  const toggleExpand = async (path: string): Promise<void> => {
    if (tree.expandedPaths().has(path)) return toggleSetValue(tree.setExpandedPaths, path, false);
    toggleSetValue(tree.setExpandedPaths, path, true);
    if (!tree.childrenMap()[path]) await loadNodeChildren(path, tree, input);
  };
  const refreshTree = async (): Promise<void> => {
    const target = tree.selectedPath() || tree.roots()[0]?.path || "";
    const expanded = Array.from(tree.expandedPaths());
    tree.setChildrenMap({});
    await Promise.all(expanded.map((p) => loadNodeChildren(p, tree, input)));
    if (target && !expanded.includes(target)) await loadNodeChildren(target, tree, input);
  };
  return { openAndExpandTarget, toggleExpand, refreshTree };
}
