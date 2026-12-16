import type { JSX } from "solid-js";
import type { TaskRunnerStats } from "../types";

interface TaskStatsGridProps {
  stats: TaskRunnerStats;
}

export function TaskStatsGrid(props: TaskStatsGridProps): JSX.Element {
  return (
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4">
        <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Saved Tasks</div>
        <div class="text-2xl font-extrabold text-white mt-1 font-mono">{props.stats.total}</div>
      </div>
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4">
        <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Active Folder Watchers
        </div>
        <div class="text-2xl font-extrabold text-emerald-400 mt-1 font-mono">
          {props.stats.watchers}
        </div>
      </div>
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4">
        <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Running Now</div>
        <div class="text-2xl font-extrabold text-indigo-400 mt-1 font-mono">
          {props.stats.running}
        </div>
      </div>
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4">
        <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Total Files Synced
        </div>
        <div class="text-2xl font-extrabold text-sky-400 mt-1 font-mono">
          {props.stats.syncedFiles}
        </div>
      </div>
    </div>
  );
}
