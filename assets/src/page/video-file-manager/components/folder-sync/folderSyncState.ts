import { createMemo, createSignal } from "solid-js";
import type { DryRunSummary, FolderSyncModalProps } from "./types";

export function createSyncTargetState(props: FolderSyncModalProps) {
  const targetAccounts = createMemo(() =>
    props.accounts.filter(
      (a) => !(a.hostname === props.srcHostname && (a.title || "") === (props.srcAccountTitle || ""))
    )
  );
  const initialKey = props.initialTargetAccount?.key || targetAccounts()[0]?.key || props.accounts[0]?.key || "";
  const [selectedAccountKey, setSelectedAccountKey] = createSignal(initialKey);
  const [dstFolderId, setDstFolderId] = createSignal("");
  const selectedTarget = createMemo(
    () =>
      props.accounts.find((a) => a.key === selectedAccountKey()) ||
      targetAccounts()[0] ||
      props.accounts[0] ||
      null
  );
  return { selectedAccountKey, setSelectedAccountKey, dstFolderId, setDstFolderId, selectedTarget };
}

export function createSyncOptionsState() {
  const [mode, setMode] = createSignal<"copy" | "sync" | "move">("copy");
  const [compareMode, setCompareMode] = createSignal<
    "size_mtime" | "size_only" | "ignore_existing" | "update_newer"
  >("size_mtime");
  const [deleteMode, setDeleteMode] = createSignal<"after" | "during" | "before" | "never">("after");
  const [transfers, setTransfers] = createSignal(4);
  const [checkers, setCheckers] = createSignal(4);
  const [maxDelete, setMaxDelete] = createSignal(0);
  const [maxRetries, setMaxRetries] = createSignal(3);
  const [includeGlobs, setIncludeGlobs] = createSignal("");
  const [excludeGlobs, setExcludeGlobs] = createSignal("*.tmp, *.part, .DS_Store");
  const [createEmpty, setCreateEmpty] = createSignal(false);
  return {
    mode, setMode, compareMode, setCompareMode, deleteMode, setDeleteMode, transfers, setTransfers,
    checkers, setCheckers, maxDelete, setMaxDelete, maxRetries, setMaxRetries, includeGlobs,
    setIncludeGlobs, excludeGlobs, setExcludeGlobs, createEmpty, setCreateEmpty,
  };
}

export function createSyncStatusState() {
  const [dryRunning, setDryRunning] = createSignal(false);
  const [starting, setStarting] = createSignal(false);
  const [savingTask, setSavingTask] = createSignal(false);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [dryRunResult, setDryRunResult] = createSignal<DryRunSummary | null>(null);
  return {
    dryRunning, setDryRunning, starting, setStarting, savingTask, setSavingTask,
    errorMsg, setErrorMsg, dryRunResult, setDryRunResult,
  };
}
