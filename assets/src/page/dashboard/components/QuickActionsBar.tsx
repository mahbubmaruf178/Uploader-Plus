import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

interface QuickActionsBarProps {
  onRefresh: () => void;
}

export function QuickActionsBar(props: QuickActionsBarProps): JSX.Element {
  return (
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-slate-800">
      <div class="min-w-0">
        <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <span class="text-indigo-400 flex items-center">{Icons.activity("w-6 h-6")}</span>
          <span>System Command Dashboard</span>
        </h1>
        <p class="text-xs sm:text-sm text-slate-400 mt-0.5">
          Live SQLite Telemetry · Downloads, Uploads, AutoMotion Rules &amp; Host Accounts Overview
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => props.onRefresh()}
          class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          {Icons.refresh("w-3.5 h-3.5")}
          <span>Refresh</span>
        </button>
      </div>
    </div>
  );
}
