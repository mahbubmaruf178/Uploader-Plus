import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  fetchSettings,
  isDirtySignal,
  loadingSignal,
  restartRequiredSignal,
  restartingAppSignal,
  revertDraft,
  saveCurrentSettings,
  savingSignal,
} from "../../signals";
import { confirmResetDefaults, confirmRestartApp } from "./actions";

function RefreshSettingsButton(): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => void fetchSettings()}
      disabled={loadingSignal.value}
      class="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-all shadow-sm cursor-pointer disabled:opacity-50"
      title="Reload from server"
    >
      <svg class={`w-4 h-4 ${loadingSignal.value ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
      </svg>
    </button>
  );
}

function SaveSettingsButton(): JSX.Element {
  const dirty = () => isDirtySignal.value;
  return (
    <button
      type="button"
      onClick={() => void saveCurrentSettings()}
      disabled={savingSignal.value || !dirty()}
      class={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer ${
        dirty()
          ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30 scale-102"
          : "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-800"
      }`}
    >
      <Show when={savingSignal.value} fallback={<><span>{Icons.save("w-3.5 h-3.5")}</span><span>Save Changes</span></>}>
        <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
        <span>Saving...</span>
      </Show>
    </button>
  );
}

function RestartAppButton(): JSX.Element {
  return (
    <button
      type="button"
      disabled={restartingAppSignal.value}
      onClick={() => void confirmRestartApp()}
      class={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 border ${
        restartRequiredSignal.value
          ? "bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300 shadow-sm"
          : "bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300 hover:text-white"
      }`}
      title="Restart Uploader Plus"
    >
      <span class={restartingAppSignal.value ? "animate-spin inline-flex" : "inline-flex"}>
        {Icons.refresh("w-3.5 h-3.5")}
      </span>
      <span>{restartingAppSignal.value ? "Restarting..." : "Restart App"}</span>
    </button>
  );
}

export function HeaderActionButtons(): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
      <Show when={isDirtySignal.value}>
        <button
          type="button"
          onClick={revertDraft}
          class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
          title="Discard unsaved edits"
        >
          {Icons.refresh("w-3.5 h-3.5")}
          <span>Discard</span>
        </button>
      </Show>
      <RefreshSettingsButton />
      <RestartAppButton />
      <button
        type="button"
        onClick={() => void confirmResetDefaults()}
        class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-rose-400 text-xs font-semibold transition-all cursor-pointer"
        title="Restore default settings"
      >
        Reset Defaults
      </button>
      <SaveSettingsButton />
    </div>
  );
}
