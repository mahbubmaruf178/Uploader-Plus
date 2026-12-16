import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { BrowseDirEntry, FolderPickerState } from "./types";

function AutocompleteItemRow(props: {
  entry: BrowseDirEntry;
  active: boolean;
  onHover: () => void;
  onPick: () => void;
}): JSX.Element {
  const cls = () =>
    props.active ? "bg-indigo-600/25 text-white" : "text-slate-200 hover:bg-slate-800/80";
  return (
    <button
      type="button"
      onMouseEnter={() => props.onHover()}
      onMouseDown={(e) => {
        e.preventDefault();
        props.onPick();
      }}
      class={`w-full px-3 py-1.5 text-left flex items-center gap-2.5 text-xs cursor-pointer transition-colors ${cls()}`}
    >
      <span class="text-amber-400/90 shrink-0">{Icons.folder("w-3.5 h-3.5")}</span>
      <span class="truncate font-medium">{props.entry.name}</span>
      <span class="ml-auto text-[10px] font-mono text-slate-500 truncate max-w-[45%]">{props.entry.path}</span>
    </button>
  );
}

function AutocompleteDropdown(props: { state: FolderPickerState }): JSX.Element {
  return (
    <Show when={props.state.acOpen() && props.state.acItems().length > 0}>
      <div class="absolute left-0 right-0 top-full mt-1.5 z-40 max-h-64 overflow-y-auto rounded-xl bg-[#111A2E] border border-slate-700/90 shadow-2xl py-1">
        <For each={props.state.acItems()}>
          {(item, idx) => (
            <AutocompleteItemRow
              entry={item}
              active={props.state.acIndex() === idx()}
              onHover={() => props.state.setAcIndex(idx())}
              onPick={() => props.state.pickCompletion(item, false)}
            />
          )}
        </For>
      </div>
    </Show>
  );
}

function PathInputBox(props: { state: FolderPickerState }): JSX.Element {
  return (
    <div class="flex items-center rounded-xl bg-slate-950 border border-slate-700/90 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 overflow-hidden">
      <input
        type="text"
        value={props.state.pathInput()}
        onInput={(e) => props.state.onPathInput(e.currentTarget.value)}
        onKeyDown={(e) => props.state.handlePathKeyDown(e)}
        placeholder="Type path to browse or filter (Tab / Enter / ↑↓)..."
        class="flex-1 min-w-0 px-3 py-2 bg-transparent text-slate-100 font-mono text-xs outline-none"
      />
      <button
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          props.state.onPathChevronClick();
        }}
        class="px-2.5 py-2 border-l border-slate-800 text-slate-400 hover:text-slate-100 hover:bg-slate-900 transition-colors cursor-pointer shrink-0"
        title="Show child folders dropdown"
      >
        {Icons.chevronDown("w-3.5 h-3.5")}
      </button>
    </div>
  );
}

export function PickerPathInput(props: { state: FolderPickerState }): JSX.Element {
  const handleFocusOut = (e: FocusEvent & { currentTarget: HTMLDivElement }) => {
    const related = e.relatedTarget as Node | null;
    if (!related || !e.currentTarget.contains(related)) props.state.setAcOpen(false);
  };
  return (
    <Show when={props.state.showPathBar()}>
      <div class="px-4 py-2.5 border-b border-slate-800/80 bg-slate-900/25">
        <div class="relative" onFocusOut={handleFocusOut}>
          <PathInputBox state={props.state} />
          <AutocompleteDropdown state={props.state} />
        </div>
      </div>
    </Show>
  );
}
