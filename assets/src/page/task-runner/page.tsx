import type { JSX } from "solid-js";
import { useTaskRunner } from "./useTaskRunner";
import { TaskRunnerHeader } from "./components/TaskRunnerHeader";
import { TaskToastBanner } from "./components/TaskToastBanner";
import { TaskStatsGrid } from "./components/TaskStatsGrid";
import { TaskFormModal } from "./components/TaskFormModal";
import { TaskListSection } from "./components/TaskListSection";

export type { LiveSyncProgress, SyncTask } from "./types";

export function TaskRunnerPage(): JSX.Element {
  const runner = useTaskRunner();

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-6 pb-20">
      <TaskRunnerHeader
        totalCount={runner.stats().total}
        onRefresh={() => void runner.loadTasks()}
        onAddTask={runner.openNewForm}
      />

      <TaskToastBanner toast={runner.toast()} onDismiss={runner.dismissToast} />

      <TaskStatsGrid stats={runner.stats()} />

      <TaskFormModal runner={runner} />

      <TaskListSection runner={runner} />
    </div>
  );
}

export default TaskRunnerPage;
