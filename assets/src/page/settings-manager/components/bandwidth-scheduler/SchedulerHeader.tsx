import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { BandwidthSchedulerController } from "./useBandwidthScheduler";

function SchedulerTitle(): JSX.Element {
  return (
    <div class="flex items-center gap-3">
      <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
        {Icons.clock("w-5 h-5")}
      </div>
      <div>
        <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
          Bandwidth &amp; Queue Scheduler
        </h2>
        <p class="text-xs text-slate-400 mt-0.5">
          Schedule speed limits or pause/resume windows (supports overnight ranges like 23:00–07:00)
        </p>
      </div>
    </div>
  );
}

export function SchedulerHeader(props: { ctrl: BandwidthSchedulerController }): JSX.Element {
  return (
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
      <SchedulerTitle />
      <div class="flex items-center gap-2.5 flex-wrap">
        <label class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={props.ctrl.config().enabled}
            onChange={(e) => props.ctrl.setEnabled(e.currentTarget.checked)}
            class="accent-indigo-500 w-3.5 h-3.5 cursor-pointer"
          />
          <span class="text-xs font-bold text-slate-200">
            {props.ctrl.config().enabled ? "Scheduler Enabled" : "Scheduler Disabled"}
          </span>
        </label>
        <button
          type="button"
          onClick={() => void props.ctrl.saveSchedule()}
          disabled={props.ctrl.saving()}
          class="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50"
        >
          {props.ctrl.saving() ? "Saving..." : "Save Schedule"}
        </button>
      </div>
    </div>
  );
}
