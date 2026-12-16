import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

interface TaskRunnerHeaderProps {
  totalCount: number;
  onRefresh: () => void;
  onAddTask: () => void;
}

export function TaskRunnerHeader(props: TaskRunnerHeaderProps): JSX.Element {
  return (
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
      <div>
        <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
          <span>Cloud Task Runner</span>
          <span
            class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30"
            title="Beta feature for testing"
          >
            Beta
          </span>
          <span class="px-2 py-0.5 rounded-full text-xs font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            {props.totalCount}
          </span>
        </h1>
        <p class="text-xs sm:text-sm text-slate-400 mt-0.5">
          Run 1-time folder syncs on demand or watch cloud folders to automatically sync newly added
          files (Beta — for testing)
        </p>
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          onClick={() => props.onRefresh()}
          class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 cursor-pointer flex items-center gap-1.5"
        >
          {Icons.refresh("w-3.5 h-3.5")}
          <span>Refresh</span>
        </button>
        <button
          type="button"
          onClick={() => props.onAddTask()}
          class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/25 cursor-pointer flex items-center gap-1.5"
        >
          {Icons.plus("w-3.5 h-3.5")}
          <span>Add Sync Task</span>
        </button>
      </div>
    </div>
  );
}
