import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { SyncTask } from "../types";

interface TaskCardActionsProps {
  task: SyncTask;
  isRunning: boolean;
  dryRunLoading: boolean;
  onRun: () => void;
  onStop: () => void;
  onDryRun: () => void;
  onToggleEnabled: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function TaskCardActions(props: TaskCardActionsProps): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-1.5 shrink-0">
      <Show
        when={props.isRunning}
        fallback={
          <button
            type="button"
            onClick={() => props.onRun()}
            class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer flex items-center gap-1.5"
          >
            {Icons.play("w-3 h-3")}
            <span>Run Sync</span>
          </button>
        }
      >
        <button
          type="button"
          onClick={() => props.onStop()}
          class="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
        >
          Stop
        </button>
      </Show>

      <button
        type="button"
        disabled={props.isRunning || props.dryRunLoading}
        onClick={() => props.onDryRun()}
        class="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/25 font-semibold cursor-pointer disabled:opacity-40"
      >
        {props.dryRunLoading ? "Checking..." : "Dry-Run"}
      </button>

      <Show when={props.task.run_mode === "watch"}>
        <button
          type="button"
          onClick={() => props.onToggleEnabled()}
          class="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
        >
          {props.task.enabled ? "Pause Watch" : "Resume Watch"}
        </button>
      </Show>

      <button
        type="button"
        onClick={() => props.onEdit()}
        class="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
        title="Edit Task"
      >
        {Icons.edit("w-3.5 h-3.5")}
      </button>
      <button
        type="button"
        onClick={() => props.onDelete()}
        class="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 cursor-pointer"
        title="Delete Task"
      >
        {Icons.trash("w-3.5 h-3.5")}
      </button>
    </div>
  );
}
