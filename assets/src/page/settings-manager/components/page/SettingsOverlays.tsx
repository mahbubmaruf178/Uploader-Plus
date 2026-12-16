import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  isDirtySignal,
  restartingAppSignal,
  revertDraft,
  saveCurrentSettings,
  savingSignal,
} from "../../signals";
import { SettingsSpinner } from "./SettingsSpinner";

function UnsavedBarActions(): JSX.Element {
  return (
    <div class="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={revertDraft}
        class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all cursor-pointer"
      >
        Discard
      </button>
      <button
        type="button"
        onClick={() => void saveCurrentSettings()}
        disabled={savingSignal.value}
        class="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
      >
        <Show when={savingSignal.value} fallback={
          <span class="flex items-center gap-1.5">{Icons.save("w-3.5 h-3.5")} Save Now</span>
        }>
          Saving...
        </Show>
      </button>
    </div>
  );
}

export function UnsavedChangesBar(): JSX.Element {
  return (
    <Show when={isDirtySignal.value}>
      <div class="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-[#0D1424]/95 backdrop-blur-md border border-indigo-500/40 rounded-2xl p-3 sm:px-6 shadow-2xl flex items-center justify-between gap-4 max-w-lg w-[92%] animate-slideUp">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-amber-400 text-sm animate-pulse">●</span>
          <div class="min-w-0">
            <span class="text-xs font-bold text-white block truncate">You have unsaved changes</span>
            <span class="text-[10px] text-slate-400 hidden sm:block truncate">
              Save to apply configuration (BitTorrent changes require restart)
            </span>
          </div>
        </div>
        <UnsavedBarActions />
      </div>
    </Show>
  );
}

export function RestartingOverlay(): JSX.Element {
  return (
    <Show when={restartingAppSignal.value}>
      <div class="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-[#0D1424] border border-indigo-500/35 rounded-2xl p-6 max-w-sm w-full text-center space-y-3 shadow-2xl">
          <SettingsSpinner class="animate-spin h-8 w-8 text-indigo-400 mx-auto" />
          <h3 class="text-sm font-bold text-white">Restarting Uploader Plus...</h3>
          <p class="text-xs text-slate-400 leading-relaxed">
            Stopping engines cleanly and relaunching with your updated settings. The app will
            reconnect automatically.
          </p>
        </div>
      </div>
    </Show>
  );
}
