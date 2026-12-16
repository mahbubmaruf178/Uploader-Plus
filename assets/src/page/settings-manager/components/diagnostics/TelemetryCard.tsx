import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  clearTestLogs,
  latencySignal,
  systemInfoSignal,
  testLogsSignal,
  testRunningSignal,
  triggerTest,
} from "../../signals";

function TestButtonSpinner(): JSX.Element {
  return (
    <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
}

function RunDiagnosticButton(): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => void triggerTest()}
      disabled={testRunningSignal.value}
      class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
    >
      <Show when={testRunningSignal.value} fallback={<><span>{Icons.zap("w-3.5 h-3.5")}</span><span>Run Diagnostic Test</span></>}>
        <TestButtonSpinner />
        <span>Testing...</span>
      </Show>
    </button>
  );
}

function TelemetryHeader(): JSX.Element {
  return (
    <div class="flex items-start justify-between pb-4 border-b border-slate-800">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
          {Icons.wrench("w-5 h-5")}
        </div>
        <div>
          <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">System Telemetry &amp; Connectivity</h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Test real-time IPC WebSocket roundtrip and verify backend engine readiness
          </p>
        </div>
      </div>
      <RunDiagnosticButton />
    </div>
  );
}

function MetricTile(props: { label: string; value: string; valueClass: string }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
      <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">{props.label}</span>
      <span class={`font-bold font-mono ${props.valueClass}`}>{props.value}</span>
    </div>
  );
}

function TelemetryMetricsGrid(props: { latencyClass: string }): JSX.Element {
  const sys = () => systemInfoSignal.value;
  return (
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
      <MetricTile label="IPC Latency" value={latencySignal.value !== null ? `${latencySignal.value} ms` : "—"} valueClass={`text-base ${props.latencyClass}`} />
      <MetricTile label="Runtime OS / Arch" value={sys() ? `${sys()!.os} / ${sys()!.arch}` : "—"} valueClass="text-xs text-slate-200" />
      <MetricTile label="Logical CPU Cores" value={`${sys()?.cpus || "—"} Cores`} valueClass="text-xs text-indigo-400" />
      <MetricTile label="Active Goroutines" value={`${sys()?.goroutines || "—"} workers`} valueClass="text-xs text-emerald-400" />
    </div>
  );
}

function TestHistoryList(): JSX.Element {
  return (
    <Show when={testLogsSignal.value.length > 0}>
      <div class="space-y-2 pt-2 border-t border-slate-800/60">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Test History</span>
          <button type="button" onClick={clearTestLogs} class="text-[10px] text-slate-500 hover:text-slate-300 font-semibold cursor-pointer">
            Clear History
          </button>
        </div>
        <div class="space-y-1.5 max-h-36 overflow-y-auto pr-1 scrollbar-thin">
          <For each={testLogsSignal.value.slice(0, 5)}>
            {(log) => (
              <div class="flex items-center justify-between p-2 rounded-lg bg-slate-950 border border-slate-800/80 text-[11px] font-mono">
                <div class="flex items-center gap-2">
                  <span class={`w-2 h-2 rounded-full shrink-0 ${log.status === "ok" ? "bg-emerald-500" : "bg-rose-500"}`} />
                  <span class="text-slate-300">{log.message}</span>
                </div>
                <div class="flex items-center gap-2.5 text-slate-500 text-[10px]">
                  <span class="text-indigo-400 font-bold">{log.latency}ms</span>
                  <span>{log.timestamp}</span>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}

export function TelemetryCard(props: { latencyClass: string }): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-5">
      <TelemetryHeader />
      <TelemetryMetricsGrid latencyClass={props.latencyClass} />
      <TestHistoryList />
    </div>
  );
}
