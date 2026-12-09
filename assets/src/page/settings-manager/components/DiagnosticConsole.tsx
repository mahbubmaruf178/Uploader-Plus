import { For, Show, type JSX } from "solid-js";
import { testLogsSignal, clearTestLogs } from "../signals";

export default function DiagnosticConsole(): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl flex flex-col h-[360px] max-h-[360px]">
      <div class="flex items-center justify-between mb-3 pb-3 border-b border-slate-800">
        <div>
          <h2 class="text-base font-semibold text-white">Diagnostic Console</h2>
          <p class="text-[11px] text-slate-400">Latency test run history</p>
        </div>
        <Show when={testLogsSignal.value.length > 0}>
          <button
            onClick={clearTestLogs}
            class="text-xs text-slate-500 hover:text-indigo-400 transition-colors py-1 px-2.5 rounded bg-slate-900 border border-slate-800 cursor-pointer"
          >
            Clear
          </button>
        </Show>
      </div>

      <div class="flex-1 overflow-y-auto space-y-2.5 pr-1 scrollbar-thin">
        <Show
          when={testLogsSignal.value.length > 0}
          fallback={
            <div class="h-full flex flex-col items-center justify-center text-slate-500 text-center p-4">
              <span class="text-xs">Click &quot;Run Connection Test&quot; to log diagnostic events</span>
            </div>
          }
        >
          <For each={testLogsSignal.value}>
            {(log) => (
              <div class="p-3 rounded-xl bg-slate-950/60 border border-slate-900/50 flex flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="text-[10px] text-indigo-400 font-mono font-medium">
                    {log.timestamp}
                  </span>
                  <span class="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-emerald-500/10 text-emerald-400">
                    {(log.status || "OK").toUpperCase()}
                  </span>
                </div>
                <p class="text-xs text-slate-300 font-medium">{log.message}</p>
                <div class="text-[10px] text-slate-500 flex items-center justify-between font-mono pt-1 border-t border-slate-900">
                  <span>Event: test</span>
                  <span>Latency: {log.latency}ms</span>
                </div>
              </div>
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}
