import { For, Show, type JSX } from "solid-js";
import type { DiffFilter, DiffRow, DiffStats } from "../diff";

interface CompareActionBarProps {
  stats: DiffStats;
  diffFilter: DiffFilter;
  searchQuery: string;
  selectedCount: number;
  onBatchCopy: (dir: "ltr" | "rtl") => void;
  onOpenSyncModal: (dir: "ltr" | "rtl") => void;
  onBatchDelete: () => void;
  onSetFilter: (filter: DiffFilter) => void;
  onSelectByPredicate: (pred: (r: DiffRow) => boolean) => void;
  onClearSelection: () => void;
  onSearchInput: (val: string) => void;
}

export function CompareActionBar(props: CompareActionBarProps): JSX.Element {
  const filterTabs = (): { id: DiffFilter; label: string; count: number }[] => [
    { id: "all", label: "All", count: props.stats.total },
    { id: "diffs", label: "Differences", count: props.stats.totalDiffs },
    { id: "left_only", label: "Left Only", count: props.stats.leftOnly },
    { id: "right_only", label: "Right Only", count: props.stats.rightOnly },
    { id: "size_diff", label: "Size Diff", count: props.stats.sizeDiff },
    { id: "matched", label: "Matched", count: props.stats.matched + props.stats.sharedFolders },
  ];

  return (
    <div class="bg-[#0D1424] border border-slate-800/90 rounded-2xl p-3.5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => props.onBatchCopy("ltr")}
            class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            title="Copy selected or missing Left files to Right (skips files that already exist)"
          >
            Copy → (Skip Exists)
          </button>
          <button
            type="button"
            onClick={() => props.onBatchCopy("rtl")}
            class="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            title="Copy selected or missing Right files to Left (skips files that already exist)"
          >
            ← Copy (Skip Exists)
          </button>
          <button
            type="button"
            onClick={() => props.onOpenSyncModal("ltr")}
            class="px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/35 text-indigo-200 text-xs font-bold transition-colors cursor-pointer"
            title="Sync Left folder to Right folder (with Dry-Run Preview for Cloud-to-Cloud)"
          >
            Sync Folder →
          </button>
          <button
            type="button"
            onClick={() => props.onOpenSyncModal("rtl")}
            class="px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/35 text-indigo-200 text-xs font-bold transition-colors cursor-pointer"
            title="Sync Right folder to Left folder (with Dry-Run Preview for Cloud-to-Cloud)"
          >
            ← Sync Folder
          </button>
          <Show when={props.selectedCount > 0}>
            <button
              type="button"
              onClick={() => props.onBatchDelete()}
              class="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-bold transition-colors cursor-pointer"
            >
              Delete Selected ({props.selectedCount})
            </button>
          </Show>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-800/80">
        <div class="flex flex-wrap items-center gap-1.5">
          <For each={filterTabs()}>
            {(tab) => (
              <button
                type="button"
                onClick={() => props.onSetFilter(tab.id)}
                class={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                  props.diffFilter === tab.id
                    ? "bg-indigo-600 text-white border-indigo-500"
                    : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span class="px-1.5 py-0.2 rounded bg-black/25 text-[10px]">{tab.count}</span>
              </button>
            )}
          </For>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={() =>
                props.onSelectByPredicate((r) => r.status === "left_only" || r.status === "folder_left")
              }
              class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-emerald-300 font-semibold cursor-pointer"
            >
              Sel Left Only
            </button>
            <button
              type="button"
              onClick={() =>
                props.onSelectByPredicate((r) => r.status === "right_only" || r.status === "folder_right")
              }
              class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sky-300 font-semibold cursor-pointer"
            >
              Sel Right Only
            </button>
            <Show when={props.selectedCount > 0}>
              <button
                type="button"
                onClick={() => props.onClearSelection()}
                class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 font-semibold cursor-pointer"
              >
                Clear ({props.selectedCount})
              </button>
            </Show>
          </div>
          <input
            type="text"
            value={props.searchQuery}
            onInput={(e) => props.onSearchInput(e.currentTarget.value)}
            placeholder="Filter filenames..."
            class="w-44 py-1.5 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs placeholder-slate-500 focus:border-indigo-500 outline-none"
          />
        </div>
      </div>
    </div>
  );
}
