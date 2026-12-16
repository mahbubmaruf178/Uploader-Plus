import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  autoTasksSignal,
  hostUploadsSignal,
  metricsComputed,
  handleClearFinished,
  showLimitsModalSignal,
} from "../signals";

export default function TopHeader(): JSX.Element {
  const finishedCount = () => {
    const metrics = metricsComputed.value;
    const fromMetrics = (metrics.completedCount || 0) + (metrics.failedCount || 0);
    if (fromMetrics > 0) return fromMetrics;

    let count = 0;
    for (const t of autoTasksSignal.value) {
      if (t.status !== "UPLOADING" && t.status !== "QUEUED" && t.status !== "PAUSED") count++;
    }
    for (const t of hostUploadsSignal.value) {
      if (t.status !== "UPLOADING" && t.status !== "QUEUED" && t.status !== "PAUSED") count++;
    }
    return count;
  };

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 pb-3 sm:pb-4 border-b border-slate-800 flex flex-col md:flex-row gap-3 sm:gap-4 justify-between items-start md:items-center flex-none">
      <div>
        <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
          <span>Host Upload Manager</span>
          <span class="px-2 py-0.5 rounded-full text-xs font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            {metricsComputed.value.total}
          </span>
        </h1>
        <p class="text-xs sm:text-sm text-slate-400 mt-0.5">
          Streaming Video Uploads & Automation Pipeline Queue
        </p>
      </div>

      {/* Action Buttons */}
      <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={() => void handleClearFinished()}
          disabled={finishedCount() === 0}
          class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          title={
            finishedCount() === 0
              ? "No finished upload history to clear"
              : "Clear completed, failed, and canceled uploads from history"
          }
        >
          {Icons.clear("w-3.5 h-3.5")}
          <span>Clear History{finishedCount() > 0 ? ` (${finishedCount()})` : ""}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            showLimitsModalSignal.value = true;
          }}
          class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer"
          title="Configure upload speed & concurrency limits"
        >
          {Icons.settings("w-3.5 h-3.5")}
          <span>Limits</span>
        </button>
      </div>
    </div>
  );
}
