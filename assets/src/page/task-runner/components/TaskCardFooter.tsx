import { Show, type JSX } from "solid-js";
import { formatTime } from "../helpers";
import type { SyncTask } from "../types";

interface TaskCardFooterProps {
  task: SyncTask;
}

export function TaskCardFooter(props: TaskCardFooterProps): JSX.Element {
  return (
    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70 text-[11px] text-slate-400">
      <div class="flex flex-wrap items-center gap-3">
        <span>
          Runs: <strong class="text-slate-200 font-mono">{props.task.total_runs}</strong>
        </span>
        <span>
          Synced:{" "}
          <strong class="text-emerald-400 font-mono">{props.task.total_files_synced}</strong>
        </span>
        <Show when={props.task.last_failed > 0}>
          <span class="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 font-mono font-bold">
            Failed: {props.task.last_failed}
          </span>
        </Show>
        <Show when={props.task.last_message}>
          <span class="text-slate-300">{props.task.last_message}</span>
        </Show>
        <Show when={props.task.last_error}>
          <span class="text-rose-400 font-medium">{props.task.last_error}</span>
        </Show>
      </div>
      <div class="flex flex-wrap items-center gap-3 font-mono text-[10px]">
        <span>Last: {formatTime(props.task.last_run_at)}</span>
        <Show when={props.task.next_run_at}>
          <span class="text-emerald-400">Next: {formatTime(props.task.next_run_at)}</span>
        </Show>
      </div>
    </div>
  );
}
