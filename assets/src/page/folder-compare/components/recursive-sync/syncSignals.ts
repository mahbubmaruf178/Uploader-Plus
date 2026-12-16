import { createSignal } from "solid-js";
import type { CompareStrategy } from "../../diff";
import type {
  DeleteMode,
  RecursiveSyncModalConfig,
  RemoteFolderOption,
  SyncDryRunSummary,
  SyncMode,
} from "./types";

export function createEndpointSignals(config: RecursiveSyncModalConfig) {
  const [srcAccountVal, setSrcAccountVal] = createSignal(config.srcAccountVal);
  const [srcFolderId, setSrcFolderId] = createSignal(config.srcFolderId);
  const [srcFolderName, setSrcFolderName] = createSignal(config.srcFolderName);
  const [dstAccountVal, setDstAccountVal] = createSignal(config.dstAccountVal);
  const [dstFolderId, setDstFolderId] = createSignal(config.dstFolderId);
  return {
    srcAccountVal,
    setSrcAccountVal,
    srcFolderId,
    setSrcFolderId,
    srcFolderName,
    setSrcFolderName,
    dstAccountVal,
    setDstAccountVal,
    dstFolderId,
    setDstFolderId,
  };
}

export function createOptionSignals() {
  const [syncMode, setSyncMode] = createSignal<SyncMode>("copy");
  const [compareMode, setCompareMode] = createSignal<CompareStrategy>("ignore_existing");
  const [deleteMode, setDeleteMode] = createSignal<DeleteMode>("never");
  const [includeGlobs, setIncludeGlobs] = createSignal("");
  const [excludeGlobs, setExcludeGlobs] = createSignal("*.tmp, *.part, .DS_Store");
  return {
    syncMode,
    setSyncMode,
    compareMode,
    setCompareMode,
    deleteMode,
    setDeleteMode,
    includeGlobs,
    setIncludeGlobs,
    excludeGlobs,
    setExcludeGlobs,
  };
}

export function createTuningSignals() {
  const [transfers, setTransfers] = createSignal(4);
  const [checkers, setCheckers] = createSignal(4);
  const [maxRetries, setMaxRetries] = createSignal(3);
  const [maxDelete, setMaxDelete] = createSignal(0);
  const [createEmptyDirs, setCreateEmptyDirs] = createSignal(false);
  return {
    transfers,
    setTransfers,
    checkers,
    setCheckers,
    maxRetries,
    setMaxRetries,
    maxDelete,
    setMaxDelete,
    createEmptyDirs,
    setCreateEmptyDirs,
  };
}

export function createPickerSignals() {
  const [showSrcPicker, setShowSrcPicker] = createSignal(false);
  const [browsingSrcFolders, setBrowsingSrcFolders] = createSignal(false);
  const [srcPickerStack, setSrcPickerStack] = createSignal<RemoteFolderOption[]>([]);
  const [srcFolders, setSrcFolders] = createSignal<RemoteFolderOption[]>([]);
  return {
    showSrcPicker,
    setShowSrcPicker,
    browsingSrcFolders,
    setBrowsingSrcFolders,
    srcPickerStack,
    setSrcPickerStack,
    srcFolders,
    setSrcFolders,
  };
}

export function createDryRunSignals() {
  const [dryRunLoading, setDryRunLoading] = createSignal(false);
  const [dryRunResult, setDryRunResult] = createSignal<SyncDryRunSummary | null>(null);
  const [dryRunError, setDryRunError] = createSignal<string | null>(null);
  return {
    dryRunLoading,
    setDryRunLoading,
    dryRunResult,
    setDryRunResult,
    dryRunError,
    setDryRunError,
  };
}

export function createSyncSignals(config: RecursiveSyncModalConfig) {
  return {
    endpoints: createEndpointSignals(config),
    options: createOptionSignals(),
    tuning: createTuningSignals(),
    picker: createPickerSignals(),
    dryRun: createDryRunSignals(),
  };
}

export type SyncSignalsState = ReturnType<typeof createSyncSignals>;
