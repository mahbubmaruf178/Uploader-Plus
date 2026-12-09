import { For, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  statusFilterSignal,
  sortBySignal,
  searchQuerySignal,
  metricsComputed,
  refreshAllUploads,
} from "../signals";

const STATUS_OPTIONS = ["ALL", "UPLOADING", "QUEUED", "PAUSED", "COMPLETED", "FAILED"] as const;

export default function UploadFilters(): JSX.Element {
  return (
    <div class="px-3.5 sm:px-6 py-2.5 sm:py-3 border-b border-slate-800/60 bg-[#0B0F19]/40 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
      <div class="flex items-center gap-1.5 sm:gap-2 overflow-x-auto thin-scroll w-full sm:w-auto pb-0.5 sm:pb-0">
        <For each={STATUS_OPTIONS}>
          {(st) => {
            const count = () => {
              const metrics = metricsComputed.value;
              return st === "ALL"
                ? metrics.total
                : st === "UPLOADING"
                  ? metrics.uploadingCount
                  : st === "QUEUED"
                    ? metrics.queuedCount
                    : st === "PAUSED"
                      ? metrics.pausedCount || 0
                      : st === "COMPLETED"
                        ? metrics.completedCount
                        : st === "FAILED"
                          ? metrics.failedCount
                          : 0;
            };
            const isActive = () => statusFilterSignal.value === st;

            return (
              <button
                onClick={() => {
                  statusFilterSignal.value = st;
                  refreshAllUploads(st);
                }}
                class={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  isActive()
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                }`}
              >
                <span>{st}</span>
                <span
                  class={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    isActive() ? "bg-white/20 text-white" : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {count()}
                </span>
              </button>
            );
          }}
        </For>
      </div>

      <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        {/* Sort Selector */}
        <div class="flex items-center gap-1.5 text-xs text-slate-400 shrink-0">
          <span class="text-[10px] font-bold uppercase tracking-wider">Sort:</span>
          <select
            value={sortBySignal.value}
            onChange={(e) => {
              sortBySignal.value = e.currentTarget.value;
            }}
            class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 font-semibold focus:outline-none focus:border-indigo-500"
          >
            <option value="newest">Newest First (Last on Top)</option>
            <option value="oldest">Oldest First (First on Top)</option>
            <option value="name">File Name</option>
            <option value="size">File Size</option>
            <option value="progress">Progress %</option>
            <option value="speed">Upload Speed</option>
          </select>
        </div>

        <div class="relative flex-1 sm:w-64 min-w-[160px]">
          <input
            type="text"
            value={searchQuerySignal.value}
            onInput={(e) => {
              searchQuerySignal.value = e.currentTarget.value;
            }}
            placeholder="Search uploads..."
            class="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <span class="absolute left-2.5 top-2 text-slate-500 text-xs pointer-events-none">
            {Icons.search("w-3.5 h-3.5")}
          </span>
        </div>
      </div>
    </div>
  );
}
