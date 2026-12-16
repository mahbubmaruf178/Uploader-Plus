import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  categoryFilterSignal,
  statusFilterSignal,
  engineFilterSignal,
  sortBySignal,
  searchQuerySignal,
  categoryCountsComputed,
  statusCountsComputed,
  fetchTasks,
} from "../signals";
import { IDM_CATEGORIES } from "../helpers";

const STATUS_OPTIONS = ["DOWNLOADING", "ALL", "QUEUED", "PAUSED", "COMPLETED", "FAILED"] as const;

export function TaskFilters(): JSX.Element {
  return (
    <div class="px-4 sm:px-6 pt-3 pb-2 border-b border-slate-800/80 space-y-3 bg-[#0B0F19]/40">
      {/* Smart Categories Bar */}
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <For each={IDM_CATEGORIES}>
          {(cat) => {
            const isActive = () => categoryFilterSignal.value === cat.id;
            const count = () => categoryCountsComputed.value[cat.id] || 0;
            return (
              <button
                onClick={() => {
                  categoryFilterSignal.value = cat.id;
                }}
                class={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                  isActive()
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                    : "bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800/80"
                }`}
              >
                <span class="inline-flex">{cat.icon("w-3.5 h-3.5")}</span>
                <span>{cat.label}</span>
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

      {/* Engine, Status, Sort & Search Toolbar */}
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Status Tabs & Engine Toggle */}
        <div class="flex flex-wrap items-center gap-2">
          {/* Status Pills */}
          <div class="flex items-center gap-1 p-1 rounded-xl bg-slate-900/80 border border-slate-800/80">
            <For each={STATUS_OPTIONS}>
              {(st) => {
                const isActive = () => statusFilterSignal.value === st;
                const count = () => statusCountsComputed.value[st] || 0;
                return (
                  <button
                    onClick={() => {
                      if (statusFilterSignal.value !== st) {
                        statusFilterSignal.value = st;
                        void fetchTasks(st);
                      }
                    }}
                    class={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wider transition-colors flex items-center gap-1.5 ${
                      isActive() ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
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

          {/* Engine Switcher */}
          <div class="flex items-center gap-1 p-1 rounded-xl bg-slate-900/80 border border-slate-800/80">
            <button
              onClick={() => {
                engineFilterSignal.value = "ALL";
              }}
              class={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                engineFilterSignal.value === "ALL"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All Engines
            </button>
            <button
              onClick={() => {
                engineFilterSignal.value = "HTTP";
              }}
              class={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
                engineFilterSignal.value === "HTTP"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <span class="inline-flex">{Icons.zap("w-3 h-3")}</span> <span>HTTP / HLS</span>
            </button>
            <button
              onClick={() => {
                engineFilterSignal.value = "TORRENT";
              }}
              class={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
                engineFilterSignal.value === "TORRENT"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <span class="inline-flex">{Icons.magnet("w-3 h-3")}</span> <span>BitTorrent</span>
            </button>
            <button
              onClick={() => {
                engineFilterSignal.value = "CLOUD";
              }}
              class={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
                engineFilterSignal.value === "CLOUD"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <span class="inline-flex">{Icons.cloud("w-3 h-3")}</span> <span>Cloud</span>
            </button>
          </div>
        </div>

        {/* Sort Dropdown & Search Bar */}
        <div class="flex items-center gap-2 w-full lg:w-auto">
          {/* Sort Dropdown (Defaults to Newest First / LIFO) */}
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider hidden sm:inline">
              SORT:
            </span>
            <select
              value={sortBySignal.value}
              onChange={(e) => {
                sortBySignal.value = e.currentTarget.value;
              }}
              class="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs font-semibold focus:border-indigo-500 outline-none"
            >
              <option value="newest">Newest First (Last on Top)</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Name (A-Z)</option>
              <option value="size">Size (Largest)</option>
              <option value="progress">Progress</option>
              <option value="speed">Speed (Fastest)</option>
            </select>
          </div>

          {/* Search Input */}
          <div class="relative flex-1 sm:w-64">
            <span class="absolute inset-y-0 left-0 pl-2.5 flex items-center text-slate-500 pointer-events-none text-xs">
              {Icons.search("w-3.5 h-3.5")}
            </span>
            <input
              type="text"
              value={searchQuerySignal.value}
              onInput={(e) => {
                searchQuerySignal.value = e.currentTarget.value;
              }}
              placeholder="Search name, URL, hash..."
              class="w-full pl-8 pr-7 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs placeholder-slate-500 focus:border-indigo-500 outline-none transition-colors"
            />
            <Show when={searchQuerySignal.value}>
              <button
                type="button"
                onClick={() => {
                  searchQuerySignal.value = "";
                }}
                class="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-500 hover:text-slate-300 text-xs"
              >
                {Icons.close("w-3.5 h-3.5")}
              </button>
            </Show>
          </div>
        </div>
      </div>
    </div>
  );
}
