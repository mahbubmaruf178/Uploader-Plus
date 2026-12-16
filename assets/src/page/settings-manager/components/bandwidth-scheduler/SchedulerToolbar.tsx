import type { JSX } from "solid-js";
import type { BandwidthSchedulerController } from "./useBandwidthScheduler";

export function SchedulerToolbar(props: { ctrl: BandwidthSchedulerController }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <button
          type="button"
          onClick={props.ctrl.addRule}
          class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold transition-all cursor-pointer"
        >
          + Add Time Window
        </button>
        <button
          type="button"
          onClick={props.ctrl.applyOvernightPreset}
          class="px-3 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/25 text-xs font-semibold transition-all cursor-pointer"
        >
          Preset: Night Unlimited / Day Throttle
        </button>
      </div>
      <span class="text-[11px] text-slate-500">
        Empty day selection applies to every day of the week
      </span>
    </div>
  );
}
