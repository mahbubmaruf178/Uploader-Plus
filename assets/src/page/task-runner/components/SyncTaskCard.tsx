import { Show, type JSX } from "solid-js";
import { getProviderBadge } from "@/lib/providers";
import type { DryRunPlan, SyncTask } from "../types";
import { DryRunSummary } from "./DryRunSummary";
import { SyncTaskProgress } from "./SyncTaskProgress";
import { TaskCardActions } from "./TaskCardActions";
import { TaskCardFooter } from "./TaskCardFooter";

interface SyncTaskCardProps {
  task: SyncTask;
  dryRunLoading: boolean;
  dryRunPlan: DryRunPlan | null;
  onRun: (task: SyncTask) => void;
  onStop: (task: SyncTask) => void;
  onDryRun: (task: SyncTask) => void;
  onToggleEnabled: (task: SyncTask) => void;
  onEdit: (task: SyncTask) => void;
  onDelete: (task: SyncTask) => void;
}

export function SyncTaskCard(props: SyncTaskCardProps): JSX.Element {
  const isRunning = () => props.task.status === "RUNNING";
  const srcBadge = () => getProviderBadge(props.task.src_hostname);
  const dstBadge = () => getProviderBadge(props.task.dst_hostname);

  const watchBadgeClass = () => {
    if (props.task.run_mode !== "watch") {
      return "bg-indigo-500/15 text-indigo-300 border-indigo-500/30";
    }
    return props.task.enabled
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
      : "bg-slate-800 text-slate-400 border-slate-700";
  };

  const statusBadgeClass = () => {
    if (isRunning()) return "bg-sky-500/15 text-sky-300 border-sky-500/30 animate-pulse";
    if (props.task.status === "FAILED") return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    if (props.task.status === "COMPLETED") {
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/25";
    }
    return "bg-slate-800/80 text-slate-400 border-slate-700";
  };

  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-5 shadow-xl space-y-3.5 text-xs">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="space-y-1.5 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-sm font-bold text-white truncate">{props.task.name}</h3>
            <span class={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${watchBadgeClass()}`}>
              {props.task.run_mode === "watch"
                ? props.task.enabled
                  ? `Watch · Every ${props.task.interval_minutes}m`
                  : "Watch Paused"
                : "1-Time Manual"}
            </span>
            <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-slate-900 text-slate-300 border border-slate-800">
              {props.task.mode} · {props.task.compare_mode}
            </span>
            <span class={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${statusBadgeClass()}`}>
              {props.task.status}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
            <span class={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${srcBadge().cls}`}>
              {srcBadge().label}
            </span>
            <span class="font-mono text-slate-400">
              {props.task.src_title || "default"} /{" "}
              {props.task.src_folder_name || props.task.src_folder_id || "Root"}
            </span>
            <span class="text-indigo-400 font-bold">→</span>
            <span class={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${dstBadge().cls}`}>
              {dstBadge().label}
            </span>
            <span class="font-mono text-slate-400">
              {props.task.dst_title || "default"} / {props.task.dst_folder_id || "Root"}
            </span>
          </div>
        </div>

        <TaskCardActions
          task={props.task}
          isRunning={isRunning()}
          dryRunLoading={props.dryRunLoading}
          onRun={() => props.onRun(props.task)}
          onStop={() => props.onStop(props.task)}
          onDryRun={() => props.onDryRun(props.task)}
          onToggleEnabled={() => props.onToggleEnabled(props.task)}
          onEdit={() => props.onEdit(props.task)}
          onDelete={() => props.onDelete(props.task)}
        />
      </div>

      <Show when={isRunning() && props.task.live_progress ? props.task.live_progress : null}>
        {(lp) => <SyncTaskProgress progress={lp()} />}
      </Show>

      <Show when={props.dryRunPlan}>{(plan) => <DryRunSummary plan={plan()} />}</Show>

      <TaskCardFooter task={props.task} />
    </div>
  );
}
