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
import { NOTIFICATION_TABS, LOG_LEVELS, type NotificationTab } from "../helpers";

function applyFilterChange(update: () => void): void {
  update();
  pageSignal.value = 1;
  void fetchLogs();
}

function useDebouncedSearch() {
  let searchTimer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = () => {
    if (!searchTimer) return;
    clearTimeout(searchTimer);
    searchTimer = null;
  };
  onCleanup(clearTimer);

  return (val: string) => {
    searchQuerySignal.value = val;
    pageSignal.value = 1;
    clearTimer();
    if (!val) {
      void fetchLogs();
      return;
    }
    searchTimer = setTimeout(() => {
      searchTimer = null;
      void fetchLogs();
    }, 250);
  };
}

function NotificationTabButton(props: { tab: NotificationTab }): JSX.Element {
  const isActive = () => viewTabSignal.value === props.tab.id;
  const activeStyle = () =>
    props.tab.id === "RAW_LOGS" ? "bg-slate-700 text-white shadow-md" : "bg-indigo-600 text-white shadow-md shadow-indigo-600/25";
  return (
    <button
      type="button"
      onClick={() => applyFilterChange(() => { viewTabSignal.value = props.tab.id; })}
      class={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
        isActive()
          ? activeStyle()
          : "bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800/80"
      }`}
    >
      <span class="flex items-center">{props.tab.icon("w-3.5 h-3.5")}</span>
      <span>{props.tab.label}</span>
    </button>
  );
}

function NotificationTabBar(): JSX.Element {
  return (
    <div class="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0">
      <For each={NOTIFICATION_TABS}>{(tab) => <NotificationTabButton tab={tab} />}</For>
    </div>
  );
}

function NotificationSearchInput(props: { value: string; onChange: (val: string) => void }): JSX.Element {
  return (
    <div class="relative flex-1 sm:w-64">
      <input
        type="text"
        placeholder="Search notifications, files..."
        value={props.value}
        onInput={(e) => props.onChange(e.currentTarget.value)}
        class="w-full pl-8 pr-7 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:border-indigo-500 outline-none placeholder:text-slate-500 transition-colors"
      />
      <span class="absolute left-2.5 top-2 text-slate-500 flex items-center">{Icons.search("w-3.5 h-3.5")}</span>
      <Show when={props.value}>
        <button
          type="button"
          onClick={() => props.onChange("")}
          class="absolute right-2 top-1.5 text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
        >
          {Icons.close("w-3.5 h-3.5")}
        </button>
      </Show>
    </div>
  );
}

function PageSizeSelector(): JSX.Element {
  return (
    <select
      value={String(pageSizeSignal.value)}
      onChange={(e) => applyFilterChange(() => { pageSizeSignal.value = Number(e.currentTarget.value); })}
      class="py-1.5 px-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 text-xs font-semibold focus:border-indigo-500 outline-none cursor-pointer shrink-0"
    >
      <option value="25">25 / page</option>
      <option value="50">50 / page</option>
      <option value="100">100 / page</option>
      <option value="200">200 / page</option>
    </select>
  );
}

function RawLogLevelBar(): JSX.Element {
  return (
    <div class="flex items-center gap-2 px-3 py-2 bg-slate-900/40 border border-slate-800/60 rounded-xl animate-fadeIn">
      <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Log Level:</span>
      <For each={LOG_LEVELS}>
        {(tab) => (
          <button
            type="button"
            onClick={() => applyFilterChange(() => { filterLevelSignal.value = tab.id; })}
            class={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 flex items-center gap-1 cursor-pointer ${
              filterLevelSignal.value === tab.id
                ? "bg-slate-700 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
            }`}
          >
            <span>{tab.label}</span>
          </button>
        )}
      </For>
    </div>
  );
}

export function NotificationFilters(): JSX.Element {
  const handleSearchChange = useDebouncedSearch();
  return (
    <div class="space-y-3">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0D1424] border border-slate-800/80 rounded-2xl p-3 sm:p-4 shadow-lg">
        <NotificationTabBar />
        <div class="flex items-center gap-2.5">
          <NotificationSearchInput value={searchQuerySignal.value} onChange={handleSearchChange} />
          <PageSizeSelector />
        </div>
      </div>
      <Show when={viewTabSignal.value === "RAW_LOGS"}>
        <RawLogLevelBar />
      </Show>
    </div>
  );
}

export default NotificationFilters;
