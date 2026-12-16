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
import { IDM_CATEGORIES, type IDMCategory } from "../helpers";

const STATUS_OPTIONS = ["DOWNLOADING", "ALL", "QUEUED", "PAUSED", "COMPLETED", "FAILED"] as const;

interface EngineOption {
  id: string;
  label: string;
  activeClass: string;
  icon?: () => JSX.Element;
}

const ENGINE_OPTIONS: EngineOption[] = [
  { id: "ALL", label: "All Engines", activeClass: "bg-indigo-600 text-white" },
  { id: "HTTP", label: "HTTP / HLS", activeClass: "bg-indigo-600 text-white", icon: () => Icons.zap("w-3 h-3") },
  { id: "TORRENT", label: "BitTorrent", activeClass: "bg-indigo-600 text-white", icon: () => Icons.magnet("w-3 h-3") },
  { id: "CLOUD", label: "Cloud", activeClass: "bg-emerald-600 text-white", icon: () => Icons.cloud("w-3 h-3") },
];

function CategoryPill(props: { cat: IDMCategory }): JSX.Element {
  const isActive = () => categoryFilterSignal.value === props.cat.id;
  const count = () => categoryCountsComputed.value[props.cat.id] || 0;
  return (
    <button
      onClick={() => {
        categoryFilterSignal.value = props.cat.id;
      }}
      class={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
        isActive()
          ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
          : "bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800/80"
      }`}
    >
      <span class="inline-flex">{props.cat.icon("w-3.5 h-3.5")}</span>
      <span>{props.cat.label}</span>
      <span class={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${isActive() ? "bg-white/20 text-white" : "bg-slate-800 text-slate-400"}`}>
        {count()}
      </span>
    </button>
  );
}

function CategoryFilterBar(): JSX.Element {
  return (
    <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
      <For each={IDM_CATEGORIES}>{(cat) => <CategoryPill cat={cat} />}</For>
    </div>
  );
}

function StatusPill(props: { status: string }): JSX.Element {
  const isActive = () => statusFilterSignal.value === props.status;
  const count = () => statusCountsComputed.value[props.status] || 0;
  const handleSelect = () => {
    if (statusFilterSignal.value === props.status) return;
    statusFilterSignal.value = props.status;
    void fetchTasks(props.status);
  };
  return (
    <button
      onClick={handleSelect}
      class={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wider transition-colors flex items-center gap-1.5 ${
        isActive() ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
      }`}
    >
      <span>{props.status}</span>
      <span class={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${isActive() ? "bg-white/20 text-white" : "bg-slate-800 text-slate-400"}`}>
        {count()}
      </span>
    </button>
  );
}

function StatusFilterGroup(): JSX.Element {
  return (
    <div class="flex items-center gap-1 p-1 rounded-xl bg-slate-900/80 border border-slate-800/80">
      <For each={STATUS_OPTIONS}>{(st) => <StatusPill status={st} />}</For>
    </div>
  );
}

function EngineButton(props: { option: EngineOption }): JSX.Element {
  const isActive = () => engineFilterSignal.value === props.option.id;
  return (
    <button
      onClick={() => {
        engineFilterSignal.value = props.option.id;
      }}
      class={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
        isActive() ? props.option.activeClass : "text-slate-400 hover:text-slate-200"
      }`}
    >
      <Show when={props.option.icon}>
        {(renderIcon) => <span class="inline-flex">{renderIcon()()}</span>}
      </Show>
      <span>{props.option.label}</span>
    </button>
  );
}

function EngineSwitcher(): JSX.Element {
  return (
    <div class="flex items-center gap-1 p-1 rounded-xl bg-slate-900/80 border border-slate-800/80">
      <For each={ENGINE_OPTIONS}>{(opt) => <EngineButton option={opt} />}</For>
    </div>
  );
}

function SortDropdown(): JSX.Element {
  return (
    <div class="flex items-center gap-1.5 shrink-0">
      <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider hidden sm:inline">SORT:</span>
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
  );
}

function SearchInput(): JSX.Element {
  return (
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
          onClick={() => { searchQuerySignal.value = ""; }}
          class="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-500 hover:text-slate-300 text-xs"
        >
          {Icons.close("w-3.5 h-3.5")}
        </button>
      </Show>
    </div>
  );
}

export function TaskFilters(): JSX.Element {
  return (
    <div class="px-4 sm:px-6 pt-3 pb-2 border-b border-slate-800/80 space-y-3 bg-[#0B0F19]/40">
      <CategoryFilterBar />
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <StatusFilterGroup />
          <EngineSwitcher />
        </div>
        <div class="flex items-center gap-2 w-full lg:w-auto">
          <SortDropdown />
          <SearchInput />
        </div>
      </div>
    </div>
  );
}
