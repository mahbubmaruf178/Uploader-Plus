import type { JSX } from "solid-js";
import type { FolderSyncController } from "./useFolderSync";

export function FolderSyncFooter(props: {
  ctrl: FolderSyncController;
  onClose: () => void;
}): JSX.Element {
  const busy = () => props.ctrl.dryRunning() || props.ctrl.starting() || props.ctrl.savingTask();

  return (
    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy()}
          onClick={() => void props.ctrl.runDryRun()}
          class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 font-bold transition-colors cursor-pointer disabled:opacity-50"
        >
          {props.ctrl.dryRunning() ? "Scanning Trees..." : "Dry-Run Preview"}
        </button>
        <button
          type="button"
          disabled={busy()}
          onClick={() => void props.ctrl.saveToTaskRunner()}
          class="px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold transition-colors cursor-pointer disabled:opacity-50"
          title="Save as a recurring folder watcher in /tasks to auto-sync newly added files"
        >
          {props.ctrl.savingTask() ? "Saving..." : "+ Save to Task Runner"}
        </button>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          onClick={() => props.onClose()}
          class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy()}
          onClick={() => void props.ctrl.executeSync()}
          class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md transition-all cursor-pointer disabled:opacity-50"
        >
          {props.ctrl.starting()
            ? "Starting..."
            : `Run 1-Time ${props.ctrl.mode().toUpperCase()} (${props.ctrl.transfers()}x)`}
        </button>
      </div>
    </div>
  );
}
