import ws from "@/lib/ws";
import { resolveItemID, resolveItemName } from "../../helpers";
import type { DryRunSummary, FolderSyncModalProps } from "./types";
import type { createSyncOptionsState, createSyncStatusState, createSyncTargetState } from "./folderSyncState";

type SyncDeps = {
  props: FolderSyncModalProps;
  target: ReturnType<typeof createSyncTargetState>;
  opts: ReturnType<typeof createSyncOptionsState>;
  status: ReturnType<typeof createSyncStatusState>;
};

export function parseGlobs(raw: string): string[] {
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

export function buildSyncPayload({ props, target, opts }: SyncDeps, dryRun: boolean) {
  const dst = target.selectedTarget();
  return {
    mode: opts.mode(),
    compare_mode: opts.compareMode(),
    delete_mode: opts.mode() === "sync" ? opts.deleteMode() : "never",
    max_delete: Math.max(0, opts.maxDelete()),
    transfers: Math.max(1, Math.min(16, opts.transfers())),
    checkers: Math.max(1, Math.min(16, opts.checkers())),
    max_retries: Math.max(0, Math.min(8, opts.maxRetries())),
    dry_run: dryRun,
    include_globs: parseGlobs(opts.includeGlobs()),
    exclude_globs: parseGlobs(opts.excludeGlobs()),
    create_empty_dirs: opts.createEmpty(),
    src_hostname: props.srcHostname,
    src_title: props.srcAccountTitle,
    src_folder_id: resolveItemID(props.srcFolder),
    src_folder_name: resolveItemName(props.srcFolder),
    dst_hostname: dst?.hostname || "",
    dst_title: dst?.title || "",
    dst_folder_id: target.dstFolderId().trim(),
  };
}

export async function runFolderDryRun(deps: SyncDeps): Promise<void> {
  if (!deps.target.selectedTarget()) {
    deps.status.setErrorMsg("Select a destination cloud account first.");
    return;
  }
  deps.status.setDryRunning(true);
  deps.status.setErrorMsg(null);
  deps.status.setDryRunResult(null);
  try {
    const res = await ws.request("host/copyfolder", buildSyncPayload(deps, true), 95000);
    if (res?.status === "ok" && res.summary) deps.status.setDryRunResult(res.summary as DryRunSummary);
    else deps.status.setErrorMsg(res?.message || "Dry-run preview failed");
  } catch (err: any) {
    deps.status.setErrorMsg(err?.message || "Dry-run preview failed");
  } finally {
    deps.status.setDryRunning(false);
  }
}

export async function executeFolderSync(deps: SyncDeps): Promise<void> {
  const dst = deps.target.selectedTarget();
  if (!dst) { deps.status.setErrorMsg("Select a destination cloud account first."); return; }
  deps.status.setStarting(true);
  deps.status.setErrorMsg(null);
  try {
    const res = await ws.request("host/copyfolder", buildSyncPayload(deps, false));
    if (res?.status === "ok") {
      const label = `${deps.opts.mode().toUpperCase()} "${resolveItemName(deps.props.srcFolder)}" (${deps.props.srcHostname} → ${dst.serviceName || dst.hostname})`;
      deps.props.onStarted(res.task_id || "", label);
      deps.props.onClose();
    } else deps.status.setErrorMsg(res?.message || "Failed to start folder sync");
  } catch (err: any) {
    deps.status.setErrorMsg(err?.message || "Failed to start folder sync");
  } finally {
    deps.status.setStarting(false);
  }
}

export async function saveFolderSyncTask(deps: SyncDeps): Promise<void> {
  const dst = deps.target.selectedTarget();
  if (!dst) { deps.status.setErrorMsg("Select a destination cloud account first."); return; }
  deps.status.setSavingTask(true);
  deps.status.setErrorMsg(null);
  try {
    const folder = resolveItemName(deps.props.srcFolder);
    const payload = { ...buildSyncPayload(deps, false), name: `Watch ${folder} (${deps.props.srcHostname} → ${dst.hostname})`, enabled: true, run_mode: "watch", interval_minutes: 15, run_immediately: false };
    const res = await ws.request("tasks/create", payload);
    if (res?.status === "ok") {
      deps.props.onSaved?.(`Saved "${folder}" to Task Runner (/tasks)`);
      deps.props.onClose();
    } else deps.status.setErrorMsg(res?.message || "Failed to save to Task Runner");
  } catch (err: any) {
    deps.status.setErrorMsg(err?.message || "Failed to save to Task Runner");
  } finally {
    deps.status.setSavingTask(false);
  }
}
