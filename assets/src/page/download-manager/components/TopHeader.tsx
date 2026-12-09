import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  showAddModalSignal,
  showLimitsModalSignal,
  handleResumeAll,
  handlePauseAll,
  handleClearCompleted,
} from "../signals";

export function TopHeader(): JSX.Element {
  return (
    <div class="p-4 sm:p-6 pb-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <div class="flex items-center gap-3">
          <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <span>Download Manager</span>
          </h1>
          <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            IDM + qBittorrent Engine
          </span>
        </div>
        <p class="text-xs text-slate-400 mt-1">
          Multi-Segment HTTP/HTTPS Work-Stealing & BitTorrent Client with Smart Categories
        </p>
      </div>

      {/* Action Buttons */}
      <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
        <button
          onClick={() => void handleResumeAll()}
          class="px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/20 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer"
          title="Resume all queued and paused downloads"
        >
          {Icons.play("w-3.5 h-3.5")}
          <span class="hidden sm:inline">Resume All</span>
        </button>

        <button
          onClick={() => void handlePauseAll()}
          class="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/20 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer"
          title="Pause all active downloads"
        >
          {Icons.pause("w-3.5 h-3.5")}
          <span class="hidden sm:inline">Pause All</span>
        </button>

        <button
          onClick={() => void handleClearCompleted()}
          class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer"
          title="Remove completed downloads from list (leaves files on disk)"
        >
          {Icons.clear("w-3.5 h-3.5")}
          <span class="hidden sm:inline">Clear Done</span>
        </button>

        <button
          onClick={() => {
            showLimitsModalSignal.value = true;
          }}
          class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer"
          title="Set Global Bandwidth & Speed Limits"
        >
          {Icons.settings("w-3.5 h-3.5")}
          <span class="hidden sm:inline">Limits</span>
        </button>

        <button
          onClick={() => {
            showAddModalSignal.value = true;
          }}
          class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
        >
          {Icons.plus("w-3.5 h-3.5")}
          <span>New Download</span>
        </button>
      </div>
    </div>
  );
}
