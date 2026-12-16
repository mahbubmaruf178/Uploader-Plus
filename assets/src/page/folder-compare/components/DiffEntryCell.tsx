import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes, formatShortDate, type PaneEntry } from "../diff";
import type { PaneSide } from "../types";

interface DiffEntryCellProps {
  side: PaneSide;
  entry: PaneEntry | null;
  peer: PaneEntry | null;
  lockstep: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onOpenFolder: (entry: PaneEntry, peer: PaneEntry | null) => void;
  onRename: (entry: PaneEntry) => void;
  onDelete: (entry: PaneEntry) => void;
}

export function DiffEntryCell(props: DiffEntryCellProps): JSX.Element {
  const isLeft = () => props.side === "left";
  const sideLabel = () => (isLeft() ? "Left" : "Right");

  return (
    <div class="px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
      <div class="flex items-center gap-2 min-w-0">
        <Show when={isLeft()}>
          <input
            type="checkbox"
            checked={Boolean(props.selected)}
            onChange={() => props.onToggleSelect?.()}
            class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 cursor-pointer shrink-0"
          />
        </Show>
        <Show
          when={props.entry}
          fallback={
            <span class="text-[11px] italic text-slate-600 select-none">
              — missing on {sideLabel()} —
            </span>
          }
        >
          {(entry) => (
            <div class="flex items-center gap-2 min-w-0">
              <span class={`shrink-0 ${entry().isFolder ? "text-amber-400" : "text-slate-400"}`}>
                {entry().isFolder ? Icons.folder("w-4 h-4") : Icons.file("w-4 h-4")}
              </span>
              <Show
                when={entry().isFolder}
                fallback={
                  <span class="text-xs font-medium text-slate-200 truncate" title={entry().name}>
                    {entry().name}
                  </span>
                }
              >
                <button
                  type="button"
                  onClick={() => props.onOpenFolder(entry(), props.peer)}
                  class={`text-xs font-bold hover:underline truncate cursor-pointer text-left ${
                    isLeft()
                      ? "text-indigo-300 hover:text-indigo-200"
                      : "text-sky-300 hover:text-sky-200"
                  }`}
                  title={`Open "${entry().name}"${
                    props.lockstep && props.peer?.isFolder ? " (Lockstep both sides)" : ""
                  }`}
                >
                  {entry().name}
                </button>
              </Show>
            </div>
          )}
        </Show>
      </div>

      <Show when={props.entry}>
        {(entry) => (
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right font-mono text-[10.5px] text-slate-400 leading-tight">
              <div>{entry().isFolder ? "Folder" : formatBytes(entry().size)}</div>
              <div class="text-[9.5px] text-slate-500">{formatShortDate(entry().modTime)}</div>
            </div>
            <button
              type="button"
              onClick={() => props.onRename(entry())}
              class={`p-1 rounded hover:bg-slate-800 text-slate-500 cursor-pointer ${
                isLeft() ? "hover:text-indigo-300" : "hover:text-sky-300"
              }`}
              title={`Rename on ${sideLabel()}`}
            >
              {Icons.edit("w-3 h-3")}
            </button>
            <button
              type="button"
              onClick={() => props.onDelete(entry())}
              class="p-1 rounded hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 cursor-pointer"
              title={`Delete from ${sideLabel()}`}
            >
              {Icons.trash("w-3 h-3")}
            </button>
          </div>
        )}
      </Show>
    </div>
  );
}
