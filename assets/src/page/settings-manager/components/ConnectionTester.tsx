import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { wsStateSignal, testRunningSignal, latencySignal, triggerTest } from "../signals";

export default function ConnectionTester(): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-6 shadow-xl relative overflow-hidden">
      <h2 class="text-lg font-semibold text-white mb-1">WebSocket Endpoint &amp; Latency Tester</h2>
      <p class="text-slate-400 text-xs mb-4 leading-relaxed">
        Verify roundtrip latency against the backend router and inspect{" "}
        <code class="text-indigo-300 font-mono px-1.5 py-0.5 rounded bg-slate-900">config.toml</code>.
      </p>

      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
        <button
          onClick={() => void triggerTest()}
          disabled={testRunningSignal.value || wsStateSignal.value !== "connected"}
          class={`relative px-5 py-2.5 rounded-xl text-xs font-semibold shadow-lg transition-all duration-200 flex items-center justify-center gap-2 select-none ${
            wsStateSignal.value !== "connected"
              ? "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700"
              : testRunningSignal.value
              ? "bg-indigo-600/50 text-indigo-200 cursor-wait"
              : "bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
          }`}
        >
          <Show
            when={testRunningSignal.value}
            fallback={
              <span class="flex items-center gap-1.5">
                {Icons.zap("w-3.5 h-3.5")} Run Connection Test
              </span>
            }
          >
            Testing latency...
          </Show>
        </button>

        <Show when={latencySignal.value !== null}>
          <div class="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <span class="text-slate-400">Roundtrip Latency:</span>
            <span class="font-bold font-mono text-indigo-400">{latencySignal.value} ms</span>
          </div>
        </Show>
      </div>
    </div>
  );
}
