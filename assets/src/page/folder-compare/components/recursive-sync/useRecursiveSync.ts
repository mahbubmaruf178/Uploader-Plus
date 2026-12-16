import { createSyncActions } from "./syncActions";
import { createFolderHandlers, createOptionHandlers } from "./syncHandlers";
import { createSyncSignals } from "./syncSignals";
import type { RecursiveSyncModalProps } from "./types";

export function useRecursiveSync(props: RecursiveSyncModalProps) {
  const state = createSyncSignals(props.config);
  const folderHandlers = createFolderHandlers(state);
  const optionHandlers = createOptionHandlers(state);
  const actions = createSyncActions(props, state);

  return {
    ...state.endpoints,
    ...state.options,
    ...state.tuning,
    ...state.picker,
    ...state.dryRun,
    ...folderHandlers,
    ...optionHandlers,
    ...actions,
  };
}
