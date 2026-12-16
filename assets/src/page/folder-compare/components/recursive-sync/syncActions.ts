import ws from "@/lib/ws";
import { canSyncFromSource } from "@/page/video-file-manager/helpers";
import { normalizeCloudEntries } from "../../diff";
import { buildSyncPayload } from "./helpers";
import type { SyncSignalsState } from "./syncSignals";
import type {
  RecursiveSyncModalProps,
  RemoteFolderOption,
  SyncDryRunSummary,
} from "./types";

function getSyncPayload(
  props: RecursiveSyncModalProps,
  state: SyncSignalsState,
  dryRun: boolean
) {
  const { endpoints, options, tuning } = state;
  return buildSyncPayload({
    cloudAccounts: props.cloudAccounts,
    srcAccountVal: endpoints.srcAccountVal(),
    dstAccountVal: endpoints.dstAccountVal(),
    srcFolderId: endpoints.srcFolderId(),
    srcFolderName: endpoints.srcFolderName(),
    dstFolderId: endpoints.dstFolderId(),
    dstCurrentFolder: props.config.dstCurrentFolder,
    syncMode: options.syncMode(),
    compareMode: options.compareMode(),
    deleteMode: options.deleteMode(),
    maxDelete: tuning.maxDelete(),
    transfers: tuning.transfers(),
    checkers: tuning.checkers(),
    maxRetries: tuning.maxRetries(),
    createEmptyDirs: tuning.createEmptyDirs(),
    includeGlobs: options.includeGlobs(),
    excludeGlobs: options.excludeGlobs(),
    dryRun,
  });
}

async function fetchCloudFolders(hostname: string, title: string, fldId: string) {
  const res = await ws.request(`host/${hostname}-files`, { title, folder_id: fldId, fld_id: fldId });
  if (res?.status !== "ok") return null;
  return normalizeCloudEntries(res)
    .filter((e) => e.isFolder && e.id)
    .map((e) => ({ id: e.id, name: e.name }));
}

async function loadSourceFoldersAction(
  props: RecursiveSyncModalProps,
  state: SyncSignalsState,
  targetFolderId?: string,
  nextStack?: RemoteFolderOption[]
) {
  const { endpoints, picker } = state;
  const srcOpt = props.cloudAccounts.find((o) => o.value === endpoints.srcAccountVal());
  if (!srcOpt || srcOpt.source.kind !== "cloud") return;
  const fldId = targetFolderId !== undefined ? targetFolderId : endpoints.srcFolderId().trim();
  picker.setBrowsingSrcFolders(true);
  picker.setShowSrcPicker(true);
  try {
    const folders = await fetchCloudFolders(srcOpt.source.hostname, srcOpt.source.title, fldId);
    picker.setSrcFolders(folders ?? []);
    if (folders && nextStack !== undefined) picker.setSrcPickerStack(nextStack);
  } catch {
    picker.setSrcFolders([]);
  } finally {
    picker.setBrowsingSrcFolders(false);
  }
}

async function runDryRunAction(props: RecursiveSyncModalProps, state: SyncSignalsState) {
  const { dryRun } = state;
  const payload = getSyncPayload(props, state, true);
  if (!payload) {
    dryRun.setDryRunError("Please select valid Source and Destination cloud accounts.");
    return;
  }
  if (!canSyncFromSource(payload.src_hostname)) {
    dryRun.setDryRunError(`${payload.src_hostname} does not support direct downloads as a sync source.`);
    return;
  }
  dryRun.setDryRunLoading(true);
  dryRun.setDryRunError(null);
  dryRun.setDryRunResult(null);
  try {
    const res = await ws.request("host/copyfolder", payload, 95000);
    if (res?.status === "ok" && res.summary) dryRun.setDryRunResult(res.summary as SyncDryRunSummary);
    else dryRun.setDryRunError(res?.message || "Dry-run preview failed");
  } catch (err: unknown) {
    dryRun.setDryRunError((err as Error)?.message || "Dry-run preview failed");
  } finally {
    dryRun.setDryRunLoading(false);
  }
}

function emitSyncStarted(
  props: RecursiveSyncModalProps,
  payload: NonNullable<ReturnType<typeof getSyncPayload>>,
  res: Record<string, unknown>
) {
  props.onSyncStarted({
    kind: "sync",
    taskId: String(res.task_id || ""),
    label: `${payload.mode.toUpperCase()}: ${payload.src_hostname} → ${payload.dst_hostname}`,
    detail: "Scanning folder trees...",
    percent: 0,
    done: 0,
    total: 0,
  });
  props.onToast(String(res.message || "Folder sync started!"), "ok");
}

async function startRecursiveSyncAction(props: RecursiveSyncModalProps, state: SyncSignalsState) {
  const payload = getSyncPayload(props, state, false);
  if (!payload) {
    props.onToast("Please select valid Source and Destination cloud accounts.", "error");
    return;
  }
  if (!canSyncFromSource(payload.src_hostname)) {
    props.onToast(`${payload.src_hostname} cannot be used as a folder sync source.`, "error");
    return;
  }
  props.onClose();
  try {
    const res = await ws.request("host/copyfolder", payload);
    if (res?.status === "ok") emitSyncStarted(props, payload, res);
    else props.onToast(res?.message || "Failed to start folder sync", "error");
  } catch (err: unknown) {
    props.onToast((err as Error)?.message || "Failed to start folder sync", "error");
  }
}

export function createSyncActions(props: RecursiveSyncModalProps, state: SyncSignalsState) {
  return {
    loadSourceFolders: (id?: string, stack?: RemoteFolderOption[]) =>
      loadSourceFoldersAction(props, state, id, stack),
    handleRunDryRun: () => runDryRunAction(props, state),
    handleStartRecursiveSync: () => startRecursiveSyncAction(props, state),
  };
}
