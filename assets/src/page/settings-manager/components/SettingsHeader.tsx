import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { showConfirm } from "@/lib/dialog";
import {
  isDirtySignal,
  savingSignal,
  loadingSignal,
  saveStatusSignal,
  restartRequiredSignal,
  restartingAppSignal,
  saveCurrentSettings,
  resetToDefaults,
  revertDraft,
  fetchSettings,
  restartApplication,
} from "../signals";

export default function SettingsHeader(): JSX.Element {
  const handleResetWithConfirm = async () => {
    const ok = await showConfirm({
      title: "Restore Factory Defaults",
      message:
        "Are you sure you want to restore all settings to their recommended factory defaults?",
      confirmText: "Restore Defaults",
      variant: "warning",
    });
    if (ok) {
      void resetToDefaults();
    }
  };

  const handleRestartWithConfirm = async () => {
    const ok = await showConfirm({
      title: "Restart Uploader Plus",
      message: isDirtySignal.value
        ? "Save unsaved changes and restart Uploader Plus now? Active transfers will automatically recover after restart."
        : "Restart Uploader Plus now? Saved downloads and settings will automatically recover.",
      confirmText: isDirtySignal.value ? "Save & Restart" : "Restart App",
      variant: "warning",
    });
    if (ok) {
      void restartApplication({
        saveFirst: isDirtySignal.value,
        reason: "Applying updated settings from UI",
      });
    }
  };

  return (
    <div class="space-y-4">
      {/* Top Title and Action Controls */}
      <div class="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800 gap-3 sm:gap-4">
        {/* Title & Badges */}
        <div>
          <div class="flex items-center gap-2.5">
            <span class="text-slate-300 flex items-center">{Icons.settings("w-6 h-6")}</span>
            <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">
              System Settings &amp; Engines
            </h1>
            <Show when={isDirtySignal.value}>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/15 text-amber-300 border border-amber-500/30 animate-pulse flex items-center gap-1">
                <span>●</span>
                <span>Unsaved Changes</span>
              </span>
            </Show>
          </div>
          <p class="text-xs sm:text-sm text-slate-400 mt-1">
            Configure HTTP multi-segment downloader, BitTorrent engine, bandwidth throttles, and
            storage paths.
          </p>
        </div>

        {/* Action Buttons */}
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

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => void fetchSettings()}
            disabled={loadingSignal.value}
            class="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-all shadow-sm cursor-pointer disabled:opacity-50"
            title="Reload from server"
          >
            <svg
              class={`w-4 h-4 ${loadingSignal.value ? "animate-spin" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>

          {/* Restart App Button */}
          <button
            type="button"
            disabled={restartingAppSignal.value}
            onClick={() => void handleRestartWithConfirm()}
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

          {/* Reset Defaults Button */}
          <button
            type="button"
            onClick={() => void handleResetWithConfirm()}
            class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-rose-400 text-xs font-semibold transition-all cursor-pointer"
            title="Restore default settings"
          >
            Reset Defaults
          </button>

          {/* Save All Changes Button */}
          <button
            type="button"
            onClick={() => void saveCurrentSettings()}
            disabled={savingSignal.value || !isDirtySignal.value}
            class={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer ${
              isDirtySignal.value
                ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30 scale-102"
                : "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-800"
            }`}
          >
            <Show
              when={savingSignal.value}
              fallback={
                <>
                  <span>{Icons.save("w-3.5 h-3.5")}</span>
                  <span>Save Changes</span>
                </>
              }
            >
              <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="4"
                />
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span>Saving...</span>
            </Show>
          </button>
        </div>
      </div>

      {/* Restart Required Banner */}
      <Show when={restartRequiredSignal.value}>
        <div class="p-3.5 rounded-2xl border bg-amber-500/10 border-amber-500/30 text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold animate-fadeIn">
          <div class="flex items-center gap-2.5">
            <span class="text-amber-400 shrink-0">{Icons.alert("w-4 h-4")}</span>
            <span>
              Engine or server settings were modified — restart Uploader Plus to apply changes.
            </span>
          </div>
          <button
            type="button"
            disabled={restartingAppSignal.value}
            onClick={() =>
              void restartApplication({
                saveFirst: isDirtySignal.value,
                reason: "Applying pending engine/server configuration changes",
              })
            }
            class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {Icons.refresh("w-3.5 h-3.5")}
            <span>{isDirtySignal.value ? "Save & Restart Now" : "Restart Now"}</span>
          </button>
        </div>
      </Show>

      {/* Live Feedback Status Banner */}
      <Show when={saveStatusSignal.value}>
        {(status) => (
          <div
            class={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-semibold animate-fadeIn ${
              status().type === "success"
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/25 text-rose-300"
            }`}
          >
            <div class="flex items-center gap-2">
              <span>
                {status().type === "success"
                  ? Icons.check("w-4 h-4 text-emerald-400")
                  : Icons.alert("w-4 h-4 text-rose-400")}
              </span>
              <span>{status().message}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                saveStatusSignal.value = null;
              }}
              class="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {Icons.close("w-3.5 h-3.5")}
            </button>
          </div>
        )}
      </Show>
    </div>
  );
}
