import type { JSX } from "solid-js";
import type { DownloadTask } from "@/types/app";
import { selectedTaskIdSignal } from "../signals";
import { openTaskContextMenu } from "./task-card/helpers";
import { TaskCardActions } from "./task-card/TaskCardActions";
import { TaskCardHeader } from "./task-card/TaskCardHeader";
import { TaskCardMetrics } from "./task-card/TaskCardMetrics";
import { TaskCardProgress } from "./task-card/TaskCardProgress";

export interface TaskCardProps {
  task: DownloadTask;
}

export function TaskCard(props: TaskCardProps): JSX.Element {
  const isSelected = () => selectedTaskIdSignal.value === props.task.id;
  const toggleSelected = () => {
    selectedTaskIdSignal.value = isSelected() ? null : props.task.id;
  };

  return (
    <div
      class={`p-3.5 sm:p-4 rounded-xl border transition-all duration-200 cursor-pointer select-none ${
        isSelected()
          ? "bg-indigo-500/10 border-indigo-500/50 shadow-lg shadow-indigo-500/5 ring-1 ring-indigo-500/30"
          : "bg-[#0D1424]/60 border-slate-800/80 hover:border-slate-700 hover:bg-[#0D1424]/90"
      }`}
      onClick={toggleSelected}
      onContextMenu={(e) => openTaskContextMenu(e, props.task)}
    >
      <div class="flex items-start justify-between gap-3 sm:gap-4">
        <div class="flex-1 min-w-0">
          <TaskCardHeader task={props.task} />
          <TaskCardMetrics task={props.task} />
          <TaskCardProgress task={props.task} />
        </div>
        <TaskCardActions task={props.task} />
      </div>
    </div>
  );
}
