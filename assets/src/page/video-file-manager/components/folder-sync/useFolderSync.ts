import type { FolderSyncModalProps } from "./types";
import {
  createSyncOptionsState,
  createSyncStatusState,
  createSyncTargetState,
} from "./folderSyncState";
import { executeFolderSync, runFolderDryRun, saveFolderSyncTask } from "./folderSyncActions";

export function useFolderSync(props: FolderSyncModalProps) {
  const target = createSyncTargetState(props);
  const opts = createSyncOptionsState();
  const status = createSyncStatusState();
  const deps = { props, target, opts, status };

  return {
    selectedAccountKey: target.selectedAccountKey,
    setSelectedAccountKey: target.setSelectedAccountKey,
    dstFolderId: target.dstFolderId,
    setDstFolderId: target.setDstFolderId,
    ...opts,
    dryRunning: status.dryRunning,
    starting: status.starting,
    savingTask: status.savingTask,
    errorMsg: status.errorMsg,
    dryRunResult: status.dryRunResult,
    setDryRunResult: status.setDryRunResult,
    runDryRun: () => runFolderDryRun(deps),
    executeSync: () => executeFolderSync(deps),
    saveToTaskRunner: () => saveFolderSyncTask(deps),
  };
}

export type FolderSyncController = ReturnType<typeof useFolderSync>;
