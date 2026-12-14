import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { draftSettingsSignal, updateDraftField } from "../signals";
import { SettingMeta } from "../helpers";

const CONN_PRESETS = [1, 2, 4, 8, 16, 32];
const SEG_PRESETS = [4, 8, 16, 32, 64];
const MIN_SPLIT_OPTIONS = [1, 2, 3, 4, 5, 8, 10];
const BUFFER_OPTIONS = [16, 32, 64, 128, 256, 512];

export default function HttpEngineSettings(): JSX.Element {
  return (
    <Show when={draftSettingsSignal.value}>
      {(draft) => (
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
          {/* Section Header */}
          <div class="flex items-start justify-between pb-4 border-b border-slate-800">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
                {Icons.globe("w-5 h-5")}
              </div>
              <div>
                <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                  HTTP / HTTPS Segmented Downloader
                </h2>
                <p class="text-xs text-slate-400 mt-0.5">
                  High-speed segmented downloading, dynamic chunk work-stealing, and connection
                  limits
                </p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/25 shrink-0 hidden sm:inline-block">
              Multi-Segment Engine
            </span>
          </div>

          {/* Controls Form Grid */}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            {/* 1. Default Connections per Download */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between">
                <div>
                  <label class="font-bold text-slate-200 block">
                    Default Connections per Task
                  </label>
                  <span class="text-[11px] text-slate-400">
                    Parallel TCP byte-range workers per task
                  </span>
                </div>
                <span class="text-sm font-mono font-bold text-indigo-400 px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800">
                  {draft().DefaultConnections || 8} conns
                </span>
              </div>
              <div class="flex items-center gap-3">
                <span class="text-[10px] text-slate-500 font-mono">1</span>
                <input
                  type="range"
                  min={1}
                  max={32}
                  value={draft().DefaultConnections || 8}
                  onInput={(e) =>
                    updateDraftField("DefaultConnections", Number(e.currentTarget.value))
                  }
                  class="w-full accent-indigo-500 cursor-pointer"
                />
                <span class="text-[10px] text-slate-500 font-mono">32</span>
              </div>
              {/* Presets */}
              <div class="flex items-center gap-1.5 pt-1">
                <span class="text-[10px] text-slate-500 font-semibold mr-1">Presets:</span>
                <For each={CONN_PRESETS}>
                  {(connVal) => (
                    <button
                      type="button"
                      onClick={() => updateDraftField("DefaultConnections", connVal)}
                      class={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                        (draft().DefaultConnections || 8) === connVal
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                      }`}
                    >
                      {connVal}
                      {connVal === 8 ? " (Def)" : ""}
                    </button>
                  )}
                </For>
              </div>
              <p class="text-[11px] text-slate-400 leading-relaxed">
                Higher values increase speed on throttled servers; lower values save CPU and network
                sockets.
              </p>
              <SettingMeta
                tomlKey="DefaultConnections"
                def="8"
                range="Min: 1 | Max: 32"
                note="Higher = speed, lower = saves CPU"
              />
            </div>

            {/* 2. Max Segments Limit */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between">
                <div>
                  <label class="font-bold text-slate-200 block">Max Segments Ceiling</label>
                  <span class="text-[11px] text-slate-400">
                    Ceiling of dynamic split chunks per task
                  </span>
                </div>
                <span class="text-sm font-mono font-bold text-indigo-400 px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800">
                  {draft().MaxSegments || 32} chunks
                </span>
              </div>
              <div class="flex items-center gap-3">
                <span class="text-[10px] text-slate-500 font-mono">1</span>
                <input
                  type="range"
                  min={1}
                  max={64}
                  value={draft().MaxSegments || 32}
                  onInput={(e) => updateDraftField("MaxSegments", Number(e.currentTarget.value))}
                  class="w-full accent-indigo-500 cursor-pointer"
                />
                <span class="text-[10px] text-slate-500 font-mono">64</span>
              </div>
              {/* Presets */}
              <div class="flex items-center gap-1.5 pt-1">
                <span class="text-[10px] text-slate-500 font-semibold mr-1">Presets:</span>
                <For each={SEG_PRESETS}>
                  {(segVal) => (
                    <button
                      type="button"
                      onClick={() => updateDraftField("MaxSegments", segVal)}
                      class={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                        (draft().MaxSegments || 32) === segVal
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                      }`}
                    >
                      {segVal}
                      {segVal === 32 ? " (Def)" : ""}
                    </button>
                  )}
                </For>
              </div>
              <p class="text-[11px] text-slate-400 leading-relaxed">
                Maximum ceiling of dynamic split chunks allowed for any single download task.
              </p>
              <SettingMeta
                tomlKey="MaxSegments"
                def="32"
                range="Min: 1 | Max: 64"
                note="Dynamic split ceiling"
              />
            </div>

            {/* 3. Dynamic Chunk Work-Stealing Splitting */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 md:col-span-2">
              <div class="flex items-center justify-between">
                <div class="space-y-1">
                  <div class="flex items-center gap-2">
                    <label class="font-bold text-slate-200">
                      Dynamic Work-Stealing Algorithm (&quot;Help Split&quot;)
                    </label>
                    <span class="px-2 py-0.2 rounded text-[9px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      Gopeed Engine Spec
                    </span>
                  </div>
                  <p class="text-[11px] text-slate-400 max-w-xl">
                    Work-stealing chunk algorithm; fast workers dynamically steal and split slow
                    chunks in half.
                  </p>
                </div>
                <label class="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={draft().EnableDynamicSplitting !== false}
                    onChange={(e) =>
                      updateDraftField("EnableDynamicSplitting", e.currentTarget.checked)
                    }
                    class="sr-only peer"
                  />
                  <div class="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
                </label>
              </div>
              <SettingMeta
                tomlKey="EnableDynamicSplitting"
                def="true"
                range="true | false"
                note="Dynamic work-stealing algorithm"
              />

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800/60">
                {/* Min Split Size */}
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] font-semibold text-slate-300">
                      Min Split Chunk Size
                    </span>
                    <span class="text-xs font-mono font-bold text-indigo-400">
                      {draft().MinSplitSizeMB || 1} MB
                    </span>
                  </div>
                  <p class="text-[10px] text-slate-400">
                    Minimum remaining chunk size in Megabytes required before it can be split.
                  </p>
                  <select
                    value={draft().MinSplitSizeMB || 1}
                    onChange={(e) =>
                      updateDraftField("MinSplitSizeMB", Number(e.currentTarget.value))
                    }
                    class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs font-semibold focus:border-indigo-500 outline-none cursor-pointer"
                  >
                    <For each={MIN_SPLIT_OPTIONS}>
                      {(mb) => (
                        <option value={mb} selected={(draft().MinSplitSizeMB || 1) === mb}>
                          {mb} MB{mb === 1 ? " (Default - Fast files)" : ""}
                        </option>
                      )}
                    </For>
                  </select>
                  <SettingMeta tomlKey="MinSplitSizeMB" def="1" range="Min: 1 | Max: 10 MB" />
                </div>

                {/* Chunk Buffer Size */}
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] font-semibold text-slate-300">
                      Worker Read Buffer Size
                    </span>
                    <span class="text-xs font-mono font-bold text-indigo-400">
                      {draft().ChunkBufferSizeKB || 64} KB
                    </span>
                  </div>
                  <p class="text-[10px] text-slate-400">
                    In-memory stream read buffer size in Kilobytes per worker (pooled via sync.Pool).
                  </p>
                  <select
                    value={draft().ChunkBufferSizeKB || 64}
                    onChange={(e) =>
                      updateDraftField("ChunkBufferSizeKB", Number(e.currentTarget.value))
                    }
                    class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs font-semibold focus:border-indigo-500 outline-none cursor-pointer"
                  >
                    <For each={BUFFER_OPTIONS}>
                      {(kb) => (
                        <option value={kb} selected={(draft().ChunkBufferSizeKB || 64) === kb}>
                          {kb} KB Buffer{kb === 64 ? " (Default - Pooled sync.Pool)" : ""}
                        </option>
                      )}
                    </For>
                  </select>
                  <SettingMeta
                    tomlKey="ChunkBufferSizeKB"
                    def="64"
                    range="Min: 16 | Max: 512 KB"
                    note="Pooled via sync.Pool"
                  />
                </div>
              </div>
            </div>

            {/* 4. User-Agent Header */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2 md:col-span-2">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <label class="font-bold text-slate-200 block">Custom HTTP User-Agent Header</label>
                <SettingMeta
                  tomlKey="UserAgent"
                  def="'UploaderPlus/2.0'"
                  range="Min: 1 char | Valid HTTP header"
                />
              </div>
              <p class="text-[11px] text-slate-400">
                Custom HTTP User-Agent header sent during inspection and downloads to prevent CDN
                blocks.
              </p>
              <input
                type="text"
                value={draft().UserAgent ?? ""}
                onInput={(e) => updateDraftField("UserAgent", e.currentTarget.value)}
                onBlur={(e) => {
                  if (!e.currentTarget.value.trim()) {
                    updateDraftField("UserAgent", "UploaderPlus/2.0");
                  }
                }}
                class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
                placeholder="UploaderPlus/2.0"
              />
            </div>

            {/* 5. Timeouts & Retries Sub-Grid */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
              <label class="font-bold text-slate-200 block">Connection Timeouts</label>
              <p class="text-[11px] text-slate-400">
                Network connection, dial, and response wait duration.
              </p>
              <div class="space-y-3">
                {/* Timeout */}
                <div class="space-y-1">
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] text-slate-300 font-medium">Request Timeout</span>
                    <div class="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={5}
                        max={300}
                        value={draft().Timeout ?? ""}
                        onInput={(e) => {
                          const raw = e.currentTarget.value;
                          if (raw === "") {
                            updateDraftField("Timeout", "");
                            return;
                          }
                          const parsed = Number(raw);
                          if (!Number.isNaN(parsed)) {
                            updateDraftField("Timeout", parsed);
                          }
                        }}
                        onBlur={(e) => {
                          const parsed = Number(e.currentTarget.value);
                          updateDraftField(
                            "Timeout",
                            Number.isFinite(parsed) && parsed > 0
                              ? Math.max(5, Math.min(300, Math.round(parsed)))
                              : 30
                          );
                        }}
                        class="w-16 py-1 px-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-center font-mono font-bold"
                      />
                      <span class="text-slate-500 text-[10px]">sec</span>
                    </div>
                  </div>
                  <SettingMeta tomlKey="Timeout" def="30" range="Min: 5 | Max: 300 sec" />
                </div>

                {/* ResponseHeaderTimeout */}
                <div class="space-y-1 pt-1 border-t border-slate-800/50">
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] text-slate-300 font-medium">
                      Response Header Timeout
                    </span>
                    <div class="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={2}
                        max={120}
                        value={draft().ResponseHeaderTimeout ?? ""}
                        onInput={(e) => {
                          const raw = e.currentTarget.value;
                          if (raw === "") {
                            updateDraftField("ResponseHeaderTimeout", "");
                            return;
                          }
                          const parsed = Number(raw);
                          if (!Number.isNaN(parsed)) {
                            updateDraftField("ResponseHeaderTimeout", parsed);
                          }
                        }}
                        onBlur={(e) => {
                          const parsed = Number(e.currentTarget.value);
                          updateDraftField(
                            "ResponseHeaderTimeout",
                            Number.isFinite(parsed) && parsed > 0
                              ? Math.max(2, Math.min(120, Math.round(parsed)))
                              : 15
                          );
                        }}
                        class="w-16 py-1 px-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-center font-mono font-bold"
                      />
                      <span class="text-slate-500 text-[10px]">sec</span>
                    </div>
                  </div>
                  <SettingMeta
                    tomlKey="ResponseHeaderTimeout"
                    def="15"
                    range="Min: 2 | Max: 120 sec"
                  />
                </div>

                {/* IdleConnTimeout */}
                <div class="space-y-1 pt-1 border-t border-slate-800/50">
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] text-slate-300 font-medium">
                      Idle Connection Timeout
                    </span>
                    <div class="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={10}
                        max={600}
                        value={draft().IdleConnTimeout ?? ""}
                        onInput={(e) => {
                          const raw = e.currentTarget.value;
                          if (raw === "") {
                            updateDraftField("IdleConnTimeout", "");
                            return;
                          }
                          const parsed = Number(raw);
                          if (!Number.isNaN(parsed)) {
                            updateDraftField("IdleConnTimeout", parsed);
                          }
                        }}
                        onBlur={(e) => {
                          const parsed = Number(e.currentTarget.value);
                          updateDraftField(
                            "IdleConnTimeout",
                            Number.isFinite(parsed) && parsed > 0
                              ? Math.max(10, Math.min(600, Math.round(parsed)))
                              : 90
                          );
                        }}
                        class="w-16 py-1 px-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-center font-mono font-bold"
                      />
                      <span class="text-slate-500 text-[10px]">sec</span>
                    </div>
                  </div>
                  <SettingMeta tomlKey="IdleConnTimeout" def="90" range="Min: 10 | Max: 600 sec" />
                </div>
              </div>
            </div>

            {/* 6. Retries & Resiliency */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
              <label class="font-bold text-slate-200 block">Retry &amp; Fault Tolerance</label>
              <div class="space-y-3">
                <div>
                  <div class="flex items-center justify-between mb-1">
                    <span class="text-[11px] text-slate-300 font-medium">Max Retry Attempts</span>
                    <span class="font-mono font-bold text-indigo-400 text-xs">
                      {draft().Retry || 5} attempts
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={draft().Retry || 5}
                    onInput={(e) => updateDraftField("Retry", Number(e.currentTarget.value))}
                    class="w-full accent-indigo-500 cursor-pointer"
                  />
                  <div class="flex items-center justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                    <span>1</span>
                    <span>20</span>
                  </div>
                </div>
                <p class="text-[11px] text-slate-400 leading-relaxed">
                  Maximum retry attempts for failed downloads or chunk timeouts before failing.
                  Automatically retries dropped connections with exponential backoff.
                </p>
                <SettingMeta tomlKey="Retry" def="5" range="Min: 1 | Max: 20 attempts" />
              </div>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
