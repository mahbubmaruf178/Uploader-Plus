import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes, type PaneSource } from "../diff";
import { sourceToValue, type BreadcrumbNode } from "../persistence";
import type { AccountOption, PaneSide } from "../types";

interface PaneCardProps {
  side: PaneSide;
  source: PaneSource;
  stack: BreadcrumbNode[];
  loading: boolean;
  error: string | null;
  entriesCount: number;
  bytes: number;
  accountOptions: AccountOption[];
  onSelectSource: (val: string) => void;
  onJumpBreadcrumb: (idx: number) => void;
  onNavigateUp: () => void;
  onCreateFolder: () => void;
  onReload: () => void;
}

export function PaneCard(props: PaneCardProps): JSX.Element {
  const srcVal = () => sourceToValue(props.source);

  return (
    <div class="bg-[#0D1424] border border-slate-800/90 rounded-2xl p-3.5 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <span
          class={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
            props.side === "left"
              ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
              : "bg-sky-500/10 text-sky-300 border-sky-500/25"
          }`}
        >
          {props.side === "left" ? "Left Pane" : "Right Pane"}
        </span>
        <span class="text-[11px] font-mono text-slate-400">
          {props.entriesCount} items · {formatBytes(props.bytes)}
        </span>
      </div>

      <select
        value={srcVal()}
        onChange={(e) => props.onSelectSource(e.currentTarget.value)}
        class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs font-semibold focus:border-indigo-500 outline-none"
      >
        <For each={props.accountOptions}>
          {(opt) => (
            <option value={opt.value} selected={srcVal() === opt.value}>
              {opt.label}
            </option>
          )}
        </For>
      </select>

      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px] min-w-0">
          <For each={props.stack}>
            {(node, idx) => (
              <>
                <Show when={idx() > 0}>
                  <span class="text-slate-600">/</span>
                </Show>
                <button
                  type="button"
                  onClick={() => props.onJumpBreadcrumb(idx())}
                  class={`px-1.5 py-0.5 rounded-md truncate max-w-[140px] cursor-pointer transition-colors ${
                    idx() === props.stack.length - 1
                      ? "text-white font-bold bg-slate-800/80"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                  }`}
                >
                  {node.name}
                </button>
              </>
            )}
          </For>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={props.stack.length <= 1}
            onClick={() => props.onNavigateUp()}
            class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-slate-300 text-[11px] font-bold cursor-pointer"
            title="Go Up One Folder"
          >
            ↑ Up
          </button>
          <button
            type="button"
            onClick={() => props.onCreateFolder()}
            class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px] font-bold cursor-pointer"
            title="Create New Folder"
          >
            + Folder
          </button>
          <button
            type="button"
            onClick={() => props.onReload()}
            class="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            title="Reload Folder"
          >
            <span class={props.loading ? "animate-spin inline-flex" : "inline-flex"}>
              {Icons.refresh("w-3.5 h-3.5")}
            </span>
          </button>
        </div>
      </div>

      <Show when={props.error}>
        <div class="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1.5">
          {props.error}
        </div>
      </Show>
    </div>
  );
}
