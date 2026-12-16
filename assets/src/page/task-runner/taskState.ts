import { createSignal, onCleanup } from "solid-js";
import type {
  CloudAccountOption,
  CompareMode,
  DeleteMode,
  DryRunState,
  RemoteFolderOption,
  RunMode,
  SyncMode,
  SyncTask,
  TaskToast,
} from "./types";

function createListAndDryRunSignals() {
  const [tasks, setTasks] = createSignal<SyncTask[]>([]);
  const [accounts, setAccounts] = createSignal<CloudAccountOption[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [showForm, setShowForm] = createSignal(false);
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [dryRunLoadingId, setDryRunLoadingId] = createSignal<string | null>(null);
  const [dryRunResult, setDryRunResult] = createSignal<DryRunState | null>(null);
  return {
    tasks, setTasks, accounts, setAccounts, loading, setLoading,
    showForm, setShowForm, editingId, setEditingId, saving, setSaving,
    dryRunLoadingId, setDryRunLoadingId, dryRunResult, setDryRunResult,
  };
}

function createScheduleFieldSignals() {
  const [name, setName] = createSignal("");
  const [runMode, setRunMode] = createSignal<RunMode>("watch");
  const [intervalMinutes, setIntervalMinutes] = createSignal(15);
  const [enabled, setEnabled] = createSignal(true);
  const [syncMode, setSyncMode] = createSignal<SyncMode>("copy");
  const [compareMode, setCompareMode] = createSignal<CompareMode>("size_mtime");
  const [deleteMode, setDeleteMode] = createSignal<DeleteMode>("never");
  return {
    name, setName, runMode, setRunMode, intervalMinutes, setIntervalMinutes,
    enabled, setEnabled, syncMode, setSyncMode, compareMode, setCompareMode,
    deleteMode, setDeleteMode,
  };
}

function createTransferFieldSignals() {
  const [transfers, setTransfers] = createSignal(4);
  const [checkers, setCheckers] = createSignal(4);
  const [maxRetries, setMaxRetries] = createSignal(3);
  const [maxDelete, setMaxDelete] = createSignal(0);
  const [createEmptyDirs, setCreateEmptyDirs] = createSignal(false);
  const [includeGlobs, setIncludeGlobs] = createSignal("");
  const [excludeGlobs, setExcludeGlobs] = createSignal("*.tmp, *.part, .DS_Store");
  return {
    transfers, setTransfers, checkers, setCheckers, maxRetries, setMaxRetries,
    maxDelete, setMaxDelete, createEmptyDirs, setCreateEmptyDirs,
    includeGlobs, setIncludeGlobs, excludeGlobs, setExcludeGlobs,
  };
}

function createEndpointSignals() {
  const [srcAccountKey, setSrcAccountKey] = createSignal("");
  const [srcFolderId, setSrcFolderId] = createSignal("");
  const [srcFolderName, setSrcFolderName] = createSignal("");
  const [dstAccountKey, setDstAccountKey] = createSignal("");
  const [dstFolderId, setDstFolderId] = createSignal("");
  const [runImmediately, setRunImmediately] = createSignal(true);
  const [fallbackSrcAccount, setFallbackSrcAccount] = createSignal<CloudAccountOption | null>(null);
  const [fallbackDstAccount, setFallbackDstAccount] = createSignal<CloudAccountOption | null>(null);
  return {
    srcAccountKey, setSrcAccountKey, srcFolderId, setSrcFolderId,
    srcFolderName, setSrcFolderName, dstAccountKey, setDstAccountKey,
    dstFolderId, setDstFolderId, runImmediately, setRunImmediately,
    fallbackSrcAccount, setFallbackSrcAccount, fallbackDstAccount, setFallbackDstAccount,
  };
}

function createPickerSignals() {
  const [browsingSrcFolders, setBrowsingSrcFolders] = createSignal(false);
  const [showSrcPicker, setShowSrcPicker] = createSignal(false);
  const [srcPickerStack, setSrcPickerStack] = createSignal<RemoteFolderOption[]>([]);
  const [srcFolders, setSrcFolders] = createSignal<RemoteFolderOption[]>([]);
  return {
    browsingSrcFolders, setBrowsingSrcFolders, showSrcPicker, setShowSrcPicker,
    srcPickerStack, setSrcPickerStack, srcFolders, setSrcFolders,
  };
}

function createToastController() {
  const [toast, setToast] = createSignal<TaskToast | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  const notify = (text: string, type: "ok" | "error" = "ok") => {
    if (toastTimer) clearTimeout(toastTimer);
    setToast({ text, type });
    toastTimer = setTimeout(() => {
      setToast(null);
      toastTimer = null;
    }, 4500);
  };
  const dismissToast = () => setToast(null);
  onCleanup(() => {
    if (toastTimer) clearTimeout(toastTimer);
  });
  return { toast, notify, dismissToast };
}

function createFormRefHelper() {
  let formRef: HTMLFormElement | undefined;
  const setFormRef = (el: HTMLFormElement | undefined) => {
    formRef = el;
  };
  const scrollFormIntoView = () => {
    queueMicrotask(() => formRef?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  return { setFormRef, scrollFormIntoView };
}

export function createTaskState() {
  const list = createListAndDryRunSignals();
  const schedule = createScheduleFieldSignals();
  const transfer = createTransferFieldSignals();
  const endpoint = createEndpointSignals();
  const picker = createPickerSignals();
  const toastCtrl = createToastController();
  const formDom = createFormRefHelper();
  return {
    ...list,
    ...schedule,
    ...transfer,
    ...endpoint,
    ...picker,
    ...toastCtrl,
    ...formDom,
  };
}

export type TaskRunnerState = ReturnType<typeof createTaskState>;
