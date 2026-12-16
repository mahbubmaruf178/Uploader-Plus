import { For, Show, type JSX } from "solid-js";
import type { DiffFilter, DiffRow as DiffRowType, PaneEntry } from "../diff";
import type { PaneSide } from "../types";
import { DiffRow } from "./DiffRow";

interface DiffTableProps {
  rows: DiffRowType[];
  leftLoading: boolean;
  rightLoading: boolean;
  diffFilter: DiffFilter;
  lockstep: boolean;
  isRowSelected: (key: string) => boolean;
  isRowBusy: (key: string) => boolean;
  onToggleSelect: (key: string) => void;
  onOpenFolder: (side: PaneSide, entry: PaneEntry, peer?: PaneEntry | null) => void;
  onRename: (side: PaneSide, entry: PaneEntry) => void;
  onDelete: (side: PaneSide, entry: PaneEntry) => void;
  onTransfer: (row: DiffRowType, dir: "ltr" | "rtl") => void;
}

export function DiffTable(props: DiffTableProps): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/90 rounded-2xl overflow-hidden shadow-xl">
      <div class="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_164px_minmax(0,1fr)] bg-slate-900/90 border-b border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
        <div class="px-3.5 py-2.5 flex items-center justify-between">
          <span>Left Folder Contents</span>
          <span>Size / Date</span>
        </div>
        <div class="px-2 py-2.5 text-center border-x border-slate-800/80 hidden md:block">
          Compare &amp; Action
        </div>
        <div class="px-3.5 py-2.5 hidden md:flex items-center justify-between">
          <span>Right Folder Contents</span>
          <span>Size / Date</span>
        </div>
      </div>

      <Show
        when={!(props.leftLoading && props.rightLoading && props.rows.length === 0)}
        fallback={
          <div class="p-10 text-center text-xs text-slate-400">
            Loading both folders for visual comparison...
          </div>
        }
      >
        <Show
          when={props.rows.length > 0}
          fallback={
            <div class="p-12 text-center space-y-2">
              <div class="text-sm font-bold text-slate-200">
                {props.diffFilter === "diffs"
                  ? "Both folders are completely in sync!"
                  : "No files or folders match this view."}
              </div>
              <p class="text-xs text-slate-500">
                Pick a different source/destination pane above or clear your filters.
              </p>
            </div>
          }
        >
          <div class="divide-y divide-slate-800/60 max-h-[60vh] overflow-y-auto scrollbar-thin">
            <For each={props.rows}>
              {(row) => (
                <DiffRow
                  row={row}
                  selected={props.isRowSelected(row.key)}
                  busy={props.isRowBusy(row.key)}
                  lockstep={props.lockstep}
                  onToggleSelect={props.onToggleSelect}
                  onOpenFolder={props.onOpenFolder}
                  onRename={props.onRename}
                  onDelete={props.onDelete}
                  onTransfer={props.onTransfer}
                />
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
