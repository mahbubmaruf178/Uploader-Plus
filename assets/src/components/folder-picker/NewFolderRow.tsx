import { Show, type JSX } from "solid-js";
import type { FolderPickerState } from "./types";

function NewFolderActions(props: { state: FolderPickerState }): JSX.Element {
  return (
    <>
      <button
        type="submit"
        disabled={props.state.creatingFolder() || !props.state.newFolderName().trim()}
        class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
      >
        {props.state.creatingFolder() ? "Creating..." : "Create"}
      </button>
      <button
        type="button"
        onClick={() => props.state.setShowNewFolder(false)}
        class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
      >
        Cancel
      </button>
    </>
  );
}

function NewFolderForm(props: { state: FolderPickerState }): JSX.Element {
  const onSubmit = (e: SubmitEvent) => {
    e.preventDefault();
    void props.state.createFolder();
  };
  return (
    <form onSubmit={onSubmit} class="px-4 py-2 border-b border-slate-800/80 bg-indigo-950/20 flex items-center gap-2">
      <input
        type="text"
        value={props.state.newFolderName()}
        onInput={(e) => props.state.setNewFolderName(e.currentTarget.value)}
        placeholder={`New folder in ${props.state.selectedPath() || "..."}`}
        class="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-slate-950 border border-indigo-500/40 text-slate-100 text-xs font-medium focus:border-indigo-400 outline-none"
      />
      <NewFolderActions state={props.state} />
    </form>
  );
}

export function NewFolderRow(props: { state: FolderPickerState }): JSX.Element {
  return (
    <Show when={props.state.showNewFolder() && props.state.selectedPath()}>
      <NewFolderForm state={props.state} />
    </Show>
  );
}
