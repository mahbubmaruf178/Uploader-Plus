import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { FolderPickerState } from "./types";

function PickerFooterButtons(props: { disabled: boolean; onCancel: () => void; onConfirm: () => void }): JSX.Element {
  return (
    <div class="flex items-center gap-2 shrink-0 justify-end">
      <button
        type="button"
        onClick={() => props.onCancel()}
        class="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={props.disabled}
        onClick={() => props.onConfirm()}
        class="px-5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 inline-flex items-center gap-1.5"
      >
        {Icons.check("w-3.5 h-3.5")}
        <span>OK</span>
      </button>
    </div>
  );
}

export function PickerFooter(props: { state: FolderPickerState; onClose: () => void }): JSX.Element {
  const chosen = () => props.state.selectedPath().trim() || props.state.pathInput().trim();
  return (
    <div class="px-4 py-3 border-t border-slate-800/90 bg-slate-900/75 rounded-b-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="min-w-0 flex-1 flex items-center gap-2 text-[11px]">
        <span class="text-slate-500 font-semibold shrink-0">Path:</span>
        <span class="font-mono text-emerald-400 truncate">{chosen() || "Select a folder"}</span>
      </div>
      <PickerFooterButtons
        disabled={!chosen()}
        onCancel={props.onClose}
        onConfirm={props.state.confirmSelection}
      />
    </div>
  );
}
