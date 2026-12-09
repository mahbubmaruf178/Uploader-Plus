import { For, Show, onCleanup, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  viewTabSignal,
  filterLevelSignal,
  searchQuerySignal,
  pageSignal,
  pageSizeSignal,
  fetchLogs,
} from "../signals";
import { NOTIFICATION_TABS, LOG_LEVELS } from "../helpers";

export function NotificationFilters(): JSX.Element {
  const currentTab = () => viewTabSignal.value;
  const currentLevel = () => filterLevelSignal.value;
  const searchQuery = () => searchQuerySignal.value;
  const pageSize = () => pageSizeSignal.value;
  const isRaw = () => currentTab() === "RAW_LOGS";

  const handleSelectTab = (tabId: string) => {
    viewTabSignal.value = tabId;
    pageSignal.value = 1;
    void fetchLogs();
  };

  const handleSelectLevel = (levelId: string) => {
    filterLevelSignal.value = levelId;
    pageSignal.value = 1;
    void fetchLogs();
  };

  let searchTimer: ReturnType<typeof setTimeout> | null = null;

  onCleanup(() => {
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
  });

  const handleSearchChange = (val: string) => {
    searchQuerySignal.value = val;
    pageSignal.value = 1;
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
    if (!val) {
      void fetchLogs();
      return;
    }
    searchTimer = setTimeout(() => {
      searchTimer = null;
      void fetchLogs();
    }, 250);
  };

  const handlePageSizeChange = (val: string) => {
    pageSizeSignal.value = Number(val);
    pageSignal.value = 1;
    void fetchLogs();
  };

  return (
    <div class="space-y-3">
      {/* Main Notification Filter Tabs */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0D1424] border border-slate-800/80 rounded-2xl p-3 sm:p-4 shadow-lg">
        {/* Category Tabs */}
        <div class="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0">
          <For each={NOTIFICATION_TABS}>
            {(tab) => {
              const isActive = () => currentTab() === tab.id;
              return (
                <button
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  class={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    isActive()
                      ? tab.id === "RAW_LOGS"
                        ? "bg-slate-700 text-white shadow-md"
                        : "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
                      : "bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800/80"
                  }`}
                >
                  <span class="flex items-center">
                    {tab.icon("w-3.5 h-3.5")}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            }}
          </For>
        </div>

        {/* Search & Page Size */}
        <div class="flex items-center gap-2.5">
          {/* Search Input */}
          <div class="relative flex-1 sm:w-64">
            <input
              type="text"
              placeholder="Search notifications, files..."
              value={searchQuery()}
              onInput={(e) => handleSearchChange(e.currentTarget.value)}
              class="w-full pl-8 pr-7 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:border-indigo-500 outline-none placeholder:text-slate-500 transition-colors"
            />
            <span class="absolute left-2.5 top-2 text-slate-500 flex items-center">
              {Icons.search("w-3.5 h-3.5")}
            </span>
            <Show when={searchQuery()}>
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                class="absolute right-2 top-1.5 text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
              >
                {Icons.close("w-3.5 h-3.5")}
              </button>
            </Show>
          </div>

          {/* Page Size Selector */}
          <select
            value={String(pageSize())}
            onChange={(e) => handlePageSizeChange(e.currentTarget.value)}
            class="py-1.5 px-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 text-xs font-semibold focus:border-indigo-500 outline-none cursor-pointer shrink-0"
          >
            <option value="25">25 / page</option>
            <option value="50">50 / page</option>
            <option value="100">100 / page</option>
            <option value="200">200 / page</option>
          </select>
        </div>
      </div>

      {/* Secondary Level Tabs (Only visible when viewing Developer Logs) */}
      <Show when={isRaw()}>
        <div class="flex items-center gap-2 px-3 py-2 bg-slate-900/40 border border-slate-800/60 rounded-xl animate-fadeIn">
          <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Log Level:</span>
          <For each={LOG_LEVELS}>
            {(tab) => {
              const isActive = () => currentLevel() === tab.id;
              return (
                <button
                  type="button"
                  onClick={() => handleSelectLevel(tab.id)}
                  class={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 flex items-center gap-1 cursor-pointer ${
                    isActive()
                      ? "bg-slate-700 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                  }`}
                >
                  <span>{tab.label}</span>
                </button>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
}

export default NotificationFilters;
