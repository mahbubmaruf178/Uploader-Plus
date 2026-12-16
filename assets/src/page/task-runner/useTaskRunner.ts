import { createTaskState } from "./taskState";
import { createTaskLoaders, createTaskStats, useTaskWsSync } from "./taskWsSync";
import { createAccountLookups, createTaskFormActions } from "./taskFormActions";
import { createFolderPickerActions } from "./folderPickerActions";
import { createTaskRunActions } from "./taskRunActions";

export function useTaskRunner() {
  const s = createTaskState();
  const loaders = createTaskLoaders(s);
  useTaskWsSync(s, loaders.loadAccounts, loaders.loadTasks);
  const stats = createTaskStats(s);
  const lookups = createAccountLookups(s);
  const formActions = createTaskFormActions(s, lookups.findAccountByKey);
  const pickerActions = createFolderPickerActions(s, lookups.findAccountByKey);
  const runActions = createTaskRunActions(s, loaders.loadTasks);

  return {
    ...s,
    stats,
    srcAccountOptions: lookups.srcAccountOptions,
    dstAccountOptions: lookups.dstAccountOptions,
    loadTasks: loaders.loadTasks,
    ...formActions,
    ...pickerActions,
    ...runActions,
  };
}

export type TaskRunnerController = ReturnType<typeof useTaskRunner>;
