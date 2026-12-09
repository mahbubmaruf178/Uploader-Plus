import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes } from "../helpers";
import { settingsSignal } from "../signals";

/**
 * Displays active runtime configuration values from `config.toml`.
 */
export default function ServerConfigCard(): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-6 shadow-xl">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h2 class="text-base font-semibold text-white">
            Active Server Configuration (config.toml)
          </h2>
          <p class="text-xs text-slate-400">Synchronized with backend runtime</p>
        </div>
      </div>

      <Show
        when={settingsSignal.value}
        fallback={
          <div class="border border-dashed border-slate-800 rounded-xl p-6 text-center bg-slate-900/10">
            <p class="text-xs text-slate-400">Connecting to backend to load configuration...</p>
          </div>
        }
      >
        {(activeConfig) => (
          <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div class="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span class="block text-[11px] text-slate-400 mb-1">Upload Timeout</span>
              <span class="text-base font-bold font-mono text-indigo-400">
                {activeConfig().Timeout}s
              </span>
            </div>
            <div class="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span class="block text-[11px] text-slate-400 mb-1">Max Chunk Size</span>
              <span class="text-base font-bold font-mono text-indigo-400">
                {formatBytes(activeConfig().ChunkSize)}
              </span>
            </div>
            <div class="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span class="block text-[11px] text-slate-400 mb-1">Retry Limit</span>
              <span class="text-base font-bold font-mono text-indigo-400">
                {activeConfig().Retry}
              </span>
            </div>
            <div class="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span class="block text-[11px] text-slate-400 mb-1">Idle Conn Timeout</span>
              <span class="text-base font-bold font-mono text-indigo-400">
                {(activeConfig().IdleConnTimeout || 0) / 1000000}s
              </span>
            </div>
            <div class="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span class="block text-[11px] text-slate-400 mb-1">Header Timeout</span>
              <span class="text-base font-bold font-mono text-indigo-400">
                {activeConfig().ResponseHeaderTimeout}s
              </span>
            </div>
            <div class="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800 flex flex-col justify-center">
              <span class="block text-[10px] text-emerald-400/90 font-medium flex items-center gap-1">
                {Icons.zap("w-3 h-3 text-emerald-400")} Connected
              </span>
              <span class="text-xs text-slate-400 font-mono">Server Sync: OK</span>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
