import { Match, Show, Switch, type JSX } from "solid-js";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { activeTabSignal, loadingSignal, settingsSignal } from "../../signals";
import HttpEngineSettings from "../HttpEngineSettings";
import TorrentEngineSettings from "../TorrentEngineSettings";
import BandwidthLimitsSettings from "../BandwidthLimitsSettings";
import StorageSettings from "../StorageSettings";
import SystemStartupSettings from "../SystemStartupSettings";
import SecuritySettings from "../SecuritySettings";
import DiagnosticsSettings from "../DiagnosticsSettings";
import { SettingsSpinner } from "./SettingsSpinner";

function SettingsLoadingCard(): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-12 text-center space-y-3 shadow-xl">
      <SettingsSpinner class="animate-spin h-8 w-8 text-indigo-500 mx-auto" />
      <span class="text-xs font-semibold text-slate-400">Loading system settings...</span>
    </div>
  );
}

function SettingsTabPanels(): JSX.Element {
  return (
    <Switch>
      <Match when={activeTabSignal.value === "HTTP"}><HttpEngineSettings /></Match>
      <Match when={activeTabSignal.value === "TORRENT"}><TorrentEngineSettings /></Match>
      <Match when={activeTabSignal.value === "LIMITS"}><BandwidthLimitsSettings /></Match>
      <Match when={activeTabSignal.value === "STORAGE"}><StorageSettings /></Match>
      <Match when={activeTabSignal.value === "SYSTEM"}><SystemStartupSettings /></Match>
      <Match when={activeTabSignal.value === "SECURITY"}><SecuritySettings /></Match>
      <Match when={activeTabSignal.value === "DIAGNOSTICS"}><DiagnosticsSettings /></Match>
    </Switch>
  );
}

export function SettingsTabContent(): JSX.Element {
  return (
    <Show when={loadingSignal.value && !settingsSignal.value} fallback={
      <div>
        <ErrorBoundary
          name={`Settings:${activeTabSignal.value}`}
          resetKey={activeTabSignal.value}
          variant="inline"
        >
          <SettingsTabPanels />
        </ErrorBoundary>
      </div>
    }>
      <SettingsLoadingCard />
    </Show>
  );
}
