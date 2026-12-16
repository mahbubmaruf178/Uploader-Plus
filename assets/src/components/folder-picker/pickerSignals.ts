import { createSelector, createSignal } from "solid-js";
import type { BrowseDirEntry, BrowseShortcut } from "./types";

export function createTreeSignals() {
  const [roots, setRoots] = createSignal<BrowseDirEntry[]>([]);
  const [shortcuts, setShortcuts] = createSignal<BrowseShortcut[]>([]);
  const [childrenMap, setChildrenMap] = createSignal<Record<string, BrowseDirEntry[]>>({});
  const [expandedPaths, setExpandedPaths] = createSignal<Set<string>>(new Set());
  const [loadingPaths, setLoadingPaths] = createSignal<Set<string>>(new Set());
  const [selectedPath, setSelectedPath] = createSignal("");
  const isRowSelected = createSelector<string, string>(selectedPath);
  return {
    roots, setRoots,
    shortcuts, setShortcuts,
    childrenMap, setChildrenMap,
    expandedPaths, setExpandedPaths,
    loadingPaths, setLoadingPaths,
    selectedPath, setSelectedPath,
    isRowSelected,
  };
}

export function createInputSignals() {
  const [pathInput, setPathInput] = createSignal("");
  const [showPathBar, setShowPathBar] = createSignal(true);
  const [showHidden, setShowHidden] = createSignal(false);
  const [acItems, setAcItems] = createSignal<BrowseDirEntry[]>([]);
  const [acOpen, setAcOpen] = createSignal(false);
  const [acIndex, setAcIndex] = createSignal(0);
  return {
    pathInput, setPathInput,
    showPathBar, setShowPathBar,
    showHidden, setShowHidden,
    acItems, setAcItems,
    acOpen, setAcOpen,
    acIndex, setAcIndex,
  };
}

export function createDialogSignals() {
  const [error, setError] = createSignal("");
  const [initializing, setInitializing] = createSignal(false);
  const [showNewFolder, setShowNewFolder] = createSignal(false);
  const [newFolderName, setNewFolderName] = createSignal("");
  const [creatingFolder, setCreatingFolder] = createSignal(false);
  return {
    error, setError,
    initializing, setInitializing,
    showNewFolder, setShowNewFolder,
    newFolderName, setNewFolderName,
    creatingFolder, setCreatingFolder,
  };
}

export type TreeSignals = ReturnType<typeof createTreeSignals>;
export type InputSignals = ReturnType<typeof createInputSignals>;
export type DialogSignals = ReturnType<typeof createDialogSignals>;
