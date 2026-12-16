import { createEffect, For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { BrowseDirEntry, FolderPickerState } from "./types";

function TreeChevronBtn(props: { expanded: boolean; loading: boolean; onToggle: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        props.onToggle();
      }}
      class="w-4 h-4 flex items-center justify-center text-slate-400 hover:text-slate-100 shrink-0 cursor-pointer"
      title={props.expanded ? "Collapse" : "Expand"}
    >
      <Show when={!props.loading} fallback={<span class="w-2.5 h-2.5 border border-indigo-400 border-t-transparent rounded-full animate-spin" />}>
        {props.expanded ? Icons.chevronDown("w-3.5 h-3.5") : Icons.chevronRight("w-3.5 h-3.5")}
      </Show>
    </button>
  );
}

function TreeNodeIcon(props: { depth: number; expanded: boolean; selected: boolean }): JSX.Element {
  const color = () => (props.selected ? "text-indigo-400" : "text-amber-400/90");
  if (props.depth === 0 && !props.expanded) return <span class={`shrink-0 ${color()}`}>{Icons.hardDrive("w-4 h-4")}</span>;
  return (
    <span class={`shrink-0 ${color()}`}>
      {props.expanded ? Icons.folderOpen("w-4 h-4") : Icons.folder("w-4 h-4")}
    </span>
  );
}

function TreeNodeRow(props: {
  entry: BrowseDirEntry;
  depth: number;
  expanded: boolean;
  loading: boolean;
  selected: boolean;
  state: FolderPickerState;
}): JSX.Element {
  let rowEl: HTMLDivElement | undefined;
  createEffect(() => {
    if (props.selected && rowEl) rowEl.scrollIntoView({ block: "nearest" });
  });
  const cls = () =>
    props.selected
      ? "bg-indigo-500/20 text-white ring-1 ring-inset ring-indigo-500/45"
      : "text-slate-300 hover:bg-slate-800/60 hover:text-slate-100";
  return (
    <div
      ref={rowEl}
      style={{ "padding-left": `${8 + props.depth * 18}px` }}
      onClick={() => props.state.selectNode(props.entry)}
      onDblClick={() => void props.state.toggleExpand(props.entry.path)}
      class={`pr-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer select-none transition-colors ${cls()}`}
    >
      <TreeChevronBtn expanded={props.expanded} loading={props.loading} onToggle={() => void props.state.toggleExpand(props.entry.path)} />
      <TreeNodeIcon depth={props.depth} expanded={props.expanded} selected={props.selected} />
      <span class="text-xs font-medium truncate">{props.entry.name}</span>
    </div>
  );
}

function TreeBranchList(props: { entries: BrowseDirEntry[]; depth: number; state: FolderPickerState }): JSX.Element {
  return (
    <For each={props.entries}>
      {(entry) => {
        const expanded = () => props.state.expandedPaths().has(entry.path);
        const loading = () => props.state.loadingPaths().has(entry.path);
        const children = () => props.state.childrenMap()[entry.path] || [];
        return (
          <div>
            <TreeNodeRow entry={entry} depth={props.depth} expanded={expanded()} loading={loading()} selected={props.state.isRowSelected(entry.path)} state={props.state} />
            <Show when={expanded() && children().length > 0}>
              <TreeBranchList entries={children()} depth={props.depth + 1} state={props.state} />
            </Show>
          </div>
        );
      }}
    </For>
  );
}

export function PickerTreeView(props: { state: FolderPickerState }): JSX.Element {
  return (
    <div class="flex-1 min-h-[280px] max-h-[360px] overflow-y-auto px-2.5 py-2 bg-slate-950/75 space-y-1">
      <Show when={props.state.error()}>
        <div class="mx-1.5 mb-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          {Icons.alertCircle("w-4 h-4 shrink-0")}
          <span class="break-all">{props.state.error()}</span>
        </div>
      </Show>
      <Show
        when={!props.state.initializing() || props.state.roots().length > 0}
        fallback={<div class="py-16 text-center text-xs text-slate-400 animate-pulse">Loading folder tree...</div>}
      >
        <TreeBranchList entries={props.state.roots()} depth={0} state={props.state} />
      </Show>
    </div>
  );
}
