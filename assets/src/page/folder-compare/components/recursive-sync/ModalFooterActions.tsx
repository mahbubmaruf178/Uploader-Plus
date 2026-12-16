import type { JSX } from "solid-js";
import type { SyncMode } from "./types";

interface ModalFooterActionsProps {
  dryRunLoading: boolean;
  syncMode: SyncMode;
  onClose: () => void;
  onRunDryRun: () => void;
  onStartSync: () => void;
}

export function ModalFooterActions(props: ModalFooterActionsProps): JSX.Element {
  return (
    <div class="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-800">
      <button
        type="button"
        onClick={() => props.onClose()}
        class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={props.dryRunLoading}
        onClick={() => props.onRunDryRun()}
        class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-indigo-500/40 text-indigo-300 font-bold disabled:opacity-50 cursor-pointer"
      >
        {props.dryRunLoading ? "Scanning..." : "Dry-Run Preview"}
      </button>
      <button
        type="button"
        onClick={() => props.onStartSync()}
        class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md cursor-pointer"
      >
        Start {props.syncMode.toUpperCase()}
      </button>
    </div>
  );
}
