import { batch } from "solid-js";
import type { CompareStrategy } from "../../diff";
import type { SyncSignalsState } from "./syncSignals";
import type { DeleteMode, RemoteFolderOption, SyncMode } from "./types";

function clearDryRun(dryRun: SyncSignalsState["dryRun"], fn: () => void) {
  return batch(() => {
    fn();
    dryRun.setDryRunResult(null);
  });
}

export function createFolderHandlers(state: SyncSignalsState) {
  const { endpoints, picker, dryRun } = state;
  return {
    onSrcAccountChange: (val: string) =>
      clearDryRun(dryRun, () => {
        endpoints.setSrcAccountVal(val);
        picker.setSrcFolders([]);
        picker.setSrcPickerStack([]);
        picker.setShowSrcPicker(false);
      }),
    onSrcFolderIdChange: (val: string) => clearDryRun(dryRun, () => endpoints.setSrcFolderId(val)),
    onSelectSrcFolder: (f: RemoteFolderOption) =>
      clearDryRun(dryRun, () => {
        endpoints.setSrcFolderId(f.id);
        endpoints.setSrcFolderName(f.name);
        picker.setShowSrcPicker(false);
      }),
    onDstAccountChange: (val: string) => clearDryRun(dryRun, () => endpoints.setDstAccountVal(val)),
    onDstFolderIdChange: (val: string) => clearDryRun(dryRun, () => endpoints.setDstFolderId(val)),
  };
}

export function createOptionHandlers(state: SyncSignalsState) {
  const { options, dryRun } = state;
  return {
    onSyncModeChange: (val: SyncMode) =>
      clearDryRun(dryRun, () => {
        options.setSyncMode(val);
        options.setDeleteMode(val === "sync" ? "after" : "never");
      }),
    onCompareModeChange: (val: CompareStrategy) =>
      clearDryRun(dryRun, () => options.setCompareMode(val)),
    onDeleteModeChange: (val: DeleteMode) => clearDryRun(dryRun, () => options.setDeleteMode(val)),
    onIncludeChange: (val: string) => clearDryRun(dryRun, () => options.setIncludeGlobs(val)),
    onExcludeChange: (val: string) => clearDryRun(dryRun, () => options.setExcludeGlobs(val)),
  };
}
