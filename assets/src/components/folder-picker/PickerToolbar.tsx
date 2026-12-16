import { For, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { BrowseShortcut, FolderPickerState } from "./types";

function ShortcutGlyph(props: { kind: string }): JSX.Element {
  if (props.kind === "home") {
    return (
      <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 10.5L12 3l9 7.5" /><path d="M5 10v10h5v-6h4v6h5V10" />
      </svg>
    );
  }
  if (props.kind === "desktop") {
    return (
      <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" />
      </svg>
    );
  }
  if (props.kind === "downloads") return Icons.download("w-4 h-4");
  return Icons.folderOpen("w-4 h-4");
}

function ToolbarIconBtn(props: {
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: JSX.Element;
}): JSX.Element {
  const cls = () =>
    props.active
      ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-300"
      : "border-transparent text-slate-300 hover:text-white hover:bg-slate-800/80";
  return (
    <button
      type="button"
      title={props.title}
      disabled={props.disabled}
      onClick={() => props.onClick()}
      class={`p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-35 inline-flex items-center justify-center ${cls()}`}
    >
      {props.children}
    </button>
  );
}

function ShortcutButtons(props: { shortcuts: BrowseShortcut[]; activePath: string; onPick: (p: string) => void }): JSX.Element {
  return (
    <div class="flex items-center gap-0.5">
      <For each={props.shortcuts}>
        {(sc) => (
          <ToolbarIconBtn title={`${sc.label} (${sc.path})`} active={props.activePath === sc.path} onClick={() => props.onPick(sc.path)}>
            <ShortcutGlyph kind={sc.kind} />
          </ToolbarIconBtn>
        )}
      </For>
    </div>
  );
}

function NewFolderIcon(): JSX.Element {
  return (
    <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
      <path d="M12 11v6M9 14h6" />
    </svg>
  );
}

function FolderActionButtons(props: { state: FolderPickerState }): JSX.Element {
  return (
    <div class="flex items-center gap-0.5">
      <ToolbarIconBtn
        title="New Folder inside selected path"
        active={props.state.showNewFolder()}
        disabled={!props.state.selectedPath()}
        onClick={() => props.state.setShowNewFolder(!props.state.showNewFolder())}
      >
        <NewFolderIcon />
      </ToolbarIconBtn>
      <ToolbarIconBtn title="Refresh folder tree" onClick={() => void props.state.refreshTree()}>
        {Icons.refresh("w-4 h-4")}
      </ToolbarIconBtn>
      <ToolbarIconBtn
        title={props.state.showHidden() ? "Hide hidden folders" : "Show hidden folders (.dot)"}
        active={props.state.showHidden()}
        onClick={() => void props.state.toggleShowHidden()}
      >
        {props.state.showHidden() ? Icons.eye("w-4 h-4") : Icons.eyeOff("w-4 h-4")}
      </ToolbarIconBtn>
    </div>
  );
}

export function PickerToolbar(props: { state: FolderPickerState }): JSX.Element {
  return (
    <div class="px-3.5 py-2 border-b border-slate-800/80 bg-slate-900/40 flex items-center justify-between gap-2">
      <div class="flex items-center gap-1.5 min-w-0">
        <ShortcutButtons
          shortcuts={props.state.shortcuts()}
          activePath={props.state.selectedPath()}
          onPick={(p) => void props.state.openAndExpandTarget(p, false)}
        />
        <span class="h-4 w-px bg-slate-800 mx-0.5 shrink-0" />
        <FolderActionButtons state={props.state} />
      </div>
      <button
        type="button"
        onClick={() => props.state.setShowPathBar(!props.state.showPathBar())}
        class="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer px-2 py-1 rounded-md hover:bg-indigo-500/10 shrink-0"
      >
        {props.state.showPathBar() ? "Hide path" : "Show path"}
      </button>
    </div>
  );
}
