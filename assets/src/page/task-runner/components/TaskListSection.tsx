import { For, Show, type JSX } from "solid-js";
import type { TaskRunnerController } from "../useTaskRunner";
import { SyncTaskCard } from "./SyncTaskCard";
import { TaskListEmpty } from "./TaskListEmpty";

interface TaskListSectionProps {
  runner: TaskRunnerController;
}

export function TaskListSection(props: TaskListSectionProps): JSX.Element {
  return (
    <Show
      when={!props.runner.loading()}
      fallback={<div class="text-xs text-slate-400 py-10 text-center">Loading sync tasks...</div>}
    >
      <Show
        when={props.runner.tasks().length > 0}
        fallback={<TaskListEmpty onCreateFirst={props.runner.openNewForm} />}
      >
        <div class="space-y-3.5">
          <For each={props.runner.tasks()}>
            {(task) => (
              <SyncTaskCard
                task={task}
                dryRunLoading={props.runner.dryRunLoadingId() === task.id}
                dryRunPlan={
                  props.runner.dryRunResult()?.taskId === task.id
                    ? props.runner.dryRunResult()!.summary
                    : null
                }
                onRun={(t) => void props.runner.handleRunNow(t)}
                onStop={(t) => void props.runner.handleStop(t)}
                onDryRun={(t) => void props.runner.handleDryRun(t)}
                onToggleEnabled={(t) => void props.runner.handleToggleEnabled(t)}
                onEdit={props.runner.openEditForm}
                onDelete={(t) => void props.runner.handleDelete(t)}
              />
            )}
          </For>
        </div>
      </Show>
    </Show>
  );
}
