import { Show, type JSX } from "solid-js";
import type { DiffRow as DiffRowType, PaneEntry } from "../diff";
import type { PaneSide } from "../types";
import { DiffEntryCell } from "./DiffEntryCell";
import { DiffStatusPill, rowBgClass } from "./DiffStatusPill";

interface DiffRowProps {
  row: DiffRowType;
  selected: boolean;
  busy: boolean;
  lockstep: boolean;
  onToggleSelect: (key: string) => void;
  onOpenFolder: (side: PaneSide, entry: PaneEntry, peer?: PaneEntry | null) => void;
  onRename: (side: PaneSide, entry: PaneEntry) => void;
  onDelete: (side: PaneSide, entry: PaneEntry) => void;
  onTransfer: (row: DiffRowType, dir: "ltr" | "rtl") => void;
}

export function DiffRow(props: DiffRowProps): JSX.Element {
  return (
    <div
      class={`grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_164px_minmax(0,1fr)] items-center transition-colors ${rowBgClass(
        props.row.status
      )} ${props.selected ? "ring-1 ring-inset ring-indigo-500/50 bg-indigo-500/10" : ""}`}
    >
      <DiffEntryCell
        side="left"
        entry={props.row.left}
        peer={props.row.right}
        lockstep={props.lockstep}
        selected={props.selected}
        onToggleSelect={() => props.onToggleSelect(props.row.key)}
        onOpenFolder={(entry, peer) => props.onOpenFolder("left", entry, peer)}
        onRename={(entry) => props.onRename("left", entry)}
        onDelete={(entry) => props.onDelete("left", entry)}
      />

      <div class="px-2 py-1.5 md:py-2.5 flex items-center justify-center gap-1.5 border-y md:border-y-0 md:border-x border-slate-800/70 bg-slate-950/35">
        <Show when={Boolean(props.row.left)}>
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onTransfer(props.row, "ltr")}
            class="px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-[11px] font-extrabold disabled:opacity-40 cursor-pointer"
            title="Copy Left → Right"
          >
            →
          </button>
        </Show>

        <DiffStatusPill status={props.row.status} />

        <Show when={Boolean(props.row.right)}>
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onTransfer(props.row, "rtl")}
            class="px-2 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/30 border border-sky-500/30 text-sky-300 text-[11px] font-extrabold disabled:opacity-40 cursor-pointer"
            title="Copy Right → Left"
          >
            ←
          </button>
        </Show>
      </div>

      <DiffEntryCell
        side="right"
        entry={props.row.right}
        peer={props.row.left}
        lockstep={props.lockstep}
        onOpenFolder={(entry, peer) => props.onOpenFolder("right", entry, peer)}
        onRename={(entry) => props.onRename("right", entry)}
        onDelete={(entry) => props.onDelete("right", entry)}
      />
    </div>
  );
}
