import { For, Match, Show, Switch, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import SettingsHeader from "./components/SettingsHeader";
import HttpEngineSettings from "./components/HttpEngineSettings";
import TorrentEngineSettings from "./components/TorrentEngineSettings";
import BandwidthLimitsSettings from "./components/BandwidthLimitsSettings";
import StorageSettings from "./components/StorageSettings";
import SystemStartupSettings from "./components/SystemStartupSettings";
import SecuritySettings from "./components/SecuritySettings";
import DiagnosticsSettings from "./components/DiagnosticsSettings";

import {
  initWebSocketListeners,
  activeTabSignal,
  isDirtySignal,
  savingSignal,
  saveCurrentSettings,
  revertDraft,
  loadingSignal,
  settingsSignal,
  restartingAppSignal,
} from "./signals";

import { SETTINGS_TABS } from "./helpers";

export default function SettingsManagerPage(): JSX.Element {
  let cleanup: (() => void) | undefined;

  onMount(() => {
    cleanup = initWebSocketListeners();
  });

  onCleanup(() => {
    cleanup?.();
  });

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-6 pb-20">
      {/* Page Header with Save / Reset / Unsaved Badge */}
      <SettingsHeader />

      {/* Horizontal Tab Navigation Bar */}
      <div class="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1 border-b border-slate-800/80">
        <For each={SETTINGS_TABS}>
          {(tab) => {
            const isActive = () => activeTabSignal.value === tab.id;
            return (
              <button
                type="button"
                onClick={() => {
                  activeTabSignal.value = tab.id;
                }}
                class={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all shrink-0 flex items-center gap-2 cursor-pointer ${
                  isActive()
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25 scale-102"
                    : "bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800/80"
                }`}
              >
                <span class="text-base flex items-center">
                  {typeof tab.icon === "function" ? tab.icon("w-4 h-4") : tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          }}
        </For>
      </div>

      {/* Loading State Overlay if settings not yet loaded */}
      <Show
        when={loadingSignal.value && !settingsSignal.value}
        fallback={
          <div>
            <ErrorBoundary
              name={`Settings:${activeTabSignal.value}`}
              resetKey={activeTabSignal.value}
              variant="inline"
            >
              <Switch>
                <Match when={activeTabSignal.value === "HTTP"}>
                  <HttpEngineSettings />
                </Match>
                <Match when={activeTabSignal.value === "TORRENT"}>
                  <TorrentEngineSettings />
                </Match>
                <Match when={activeTabSignal.value === "LIMITS"}>
                  <BandwidthLimitsSettings />
                </Match>
                <Match when={activeTabSignal.value === "STORAGE"}>
                  <StorageSettings />
                </Match>
                <Match when={activeTabSignal.value === "SYSTEM"}>
                  <SystemStartupSettings />
                </Match>
                <Match when={activeTabSignal.value === "SECURITY"}>
                  <SecuritySettings />
                </Match>
                <Match when={activeTabSignal.value === "DIAGNOSTICS"}>
                  <DiagnosticsSettings />
                </Match>
              </Switch>
            </ErrorBoundary>
          </div>
        }
      >
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-12 text-center space-y-3 shadow-xl">
          <svg
            class="animate-spin h-8 w-8 text-indigo-500 mx-auto"
            fill="none"
            viewBox="0 0 24 24"
          >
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
          <span class="text-xs font-semibold text-slate-400">Loading system settings...</span>
        </div>
      </Show>

      {/* Floating Unsaved Changes Bottom Bar (Always accessible when edits are made) */}
      <Show when={isDirtySignal.value}>
        <div class="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-[#0D1424]/95 backdrop-blur-md border border-indigo-500/40 rounded-2xl p-3 sm:px-6 shadow-2xl flex items-center justify-between gap-4 max-w-lg w-[92%] animate-slideUp">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="text-amber-400 text-sm animate-pulse">●</span>
            <div class="min-w-0">
              <span class="text-xs font-bold text-white block truncate">
                You have unsaved changes
              </span>
              <span class="text-[10px] text-slate-400 hidden sm:block truncate">
                Save to apply configuration (BitTorrent changes require restart)
              </span>
            </div>
          </div>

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
              <Show
                when={savingSignal.value}
                fallback={
                  <span class="flex items-center gap-1.5">
                    {Icons.save("w-3.5 h-3.5")} Save Now
                  </span>
                }
              >
                Saving...
              </Show>
            </button>
          </div>
        </div>
      </Show>

      {/* Fullscreen Restarting Overlay */}
      <Show when={restartingAppSignal.value}>
        <div class="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div class="bg-[#0D1424] border border-indigo-500/35 rounded-2xl p-6 max-w-sm w-full text-center space-y-3 shadow-2xl">
            <svg
              class="animate-spin h-8 w-8 text-indigo-400 mx-auto"
              fill="none"
              viewBox="0 0 24 24"
            >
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
            <h3 class="text-sm font-bold text-white">Restarting Uploader Plus...</h3>
            <p class="text-xs text-slate-400 leading-relaxed">
              Stopping engines cleanly and relaunching with your updated settings. The app will
              reconnect automatically.
            </p>
          </div>
        </div>
      </Show>
    </div>
  );
}

export { SettingsManagerPage as SettingsManager };
