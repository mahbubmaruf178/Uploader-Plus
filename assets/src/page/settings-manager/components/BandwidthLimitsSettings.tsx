import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { draftSettingsSignal, updateDraftField } from "../signals";
import { SPEED_PRESETS, formatSpeed, formatBytes, SettingMeta } from "../helpers";
import BandwidthSchedulerCard from "./BandwidthSchedulerCard";

const CONCURRENCY_PRESETS = [1, 3, 5, 8, 10, 15];
const CHUNK_PRESETS = [
  { label: "5 MB (S3 Min)", bytes: 5242880 },
  { label: "16 MB", bytes: 16777216 },
  { label: "32 MB (Default)", bytes: 33554432 },
  { label: "64 MB", bytes: 67108864 },
  { label: "100 MB (Max)", bytes: 104857600 },
];

export default function BandwidthLimitsSettings(): JSX.Element {
  return (
    <Show when={draftSettingsSignal.value}>
      {(draft) => {
        const currentDL = () => draft().GlobalDownloadLimit || 0;
        const currentUL = () => draft().GlobalUploadLimit || 0;

        return (
          <div class="space-y-6">
          <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
            {/* Section Header */}
            <div class="flex items-start justify-between pb-4 border-b border-slate-800">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0 text-amber-400">
                  {Icons.zap("w-5 h-5")}
                </div>
                <div>
                  <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                    Speed &amp; Bandwidth Throttling
                  </h2>
                  <p class="text-xs text-slate-400 mt-0.5">
                    Control global network bandwidth limits and active task concurrency ceilings
                  </p>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/25 shrink-0 hidden sm:inline-block">
                Traffic Shaper
              </span>
            </div>

            {/* Settings Grid */}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              {/* 1. Max Concurrent Active Downloads */}
              <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <label class="font-bold text-slate-200 block">Max Active Downloads</label>
                    <span class="text-[11px] text-slate-400">
                      Simultaneous running download tasks
                    </span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={draft().MaxActiveDownloads ?? ""}
                      onInput={(e) => {
                        const raw = e.currentTarget.value;
                        if (raw === "") {
                          updateDraftField("MaxActiveDownloads", "");
                          return;
                        }
                        const parsed = Number(raw);
                        if (!Number.isNaN(parsed)) {
                          updateDraftField("MaxActiveDownloads", parsed);
                        }
                      }}
                      onBlur={(e) => {
                        const parsed = Number(e.currentTarget.value);
                        const clamped =
                          Number.isFinite(parsed) && parsed > 0
                            ? Math.max(1, Math.min(50, Math.round(parsed)))
                            : 5;
                        updateDraftField("MaxActiveDownloads", clamped);
                      }}
                      class="w-14 text-center text-sm font-mono font-bold text-indigo-400 px-1.5 py-0.5 rounded-lg bg-slate-950 border border-slate-800 outline-none focus:border-indigo-500"
                    />
                    <span class="text-xs text-slate-400 font-medium">tasks</span>
                  </div>
                </div>
                <div class="flex items-center gap-3">
                  <span class="text-[10px] text-slate-500 font-mono">1</span>
                  <input
                    type="range"
                    min={1}
                    max={50}
                    value={Number(draft().MaxActiveDownloads) || 5}
                    onInput={(e) =>
                      updateDraftField("MaxActiveDownloads", Number(e.currentTarget.value))
                    }
                    class="w-full accent-indigo-500 cursor-pointer"
                  />
                  <span class="text-[10px] text-slate-500 font-mono">50</span>
                </div>
                {/* Quick Concurrency Presets */}
                <div class="flex items-center gap-1.5 pt-1">
                  <span class="text-[10px] text-slate-500 font-semibold mr-1">Presets:</span>
                  <For each={CONCURRENCY_PRESETS}>
                    {(presetVal) => (
                      <button
                        type="button"
                        onClick={() => updateDraftField("MaxActiveDownloads", presetVal)}
                        class={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                          (draft().MaxActiveDownloads ?? 5) === presetVal
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                        }`}
                      >
                        {presetVal}
                        {presetVal === 5 ? " (Def)" : ""}
                      </button>
                    )}
                  </For>
                </div>
                <p class="text-[11px] text-slate-400 leading-relaxed">
                  Maximum concurrent active download tasks. Additional tasks wait in QUEUED state
                  and start automatically as active downloads finish.
                </p>
                <SettingMeta
                  tomlKey="MaxActiveDownloads"
                  def="5"
                  range="Min: 1 | Max: 50"
                  note="Queued state above ceiling"
                />
              </div>

              {/* 2. Max Concurrent Active Uploads */}
              <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <label class="font-bold text-slate-200 block">Max Active Uploads</label>
                    <span class="text-[11px] text-slate-400">Simultaneous running host uploads</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={draft().MaxActiveUploads ?? ""}
                      onInput={(e) => {
                        const raw = e.currentTarget.value;
                        if (raw === "") {
                          updateDraftField("MaxActiveUploads", "");
                          return;
                        }
                        const parsed = Number(raw);
                        if (!Number.isNaN(parsed)) {
                          updateDraftField("MaxActiveUploads", parsed);
                        }
                      }}
                      onBlur={(e) => {
                        const parsed = Number(e.currentTarget.value);
                        const clamped =
                          Number.isFinite(parsed) && parsed > 0
                            ? Math.max(1, Math.min(30, Math.round(parsed)))
                            : 5;
                        updateDraftField("MaxActiveUploads", clamped);
                      }}
                      class="w-14 text-center text-sm font-mono font-bold text-indigo-400 px-1.5 py-0.5 rounded-lg bg-slate-950 border border-slate-800 outline-none focus:border-indigo-500"
                    />
                    <span class="text-xs text-slate-400 font-medium">tasks</span>
                  </div>
                </div>
                <div class="flex items-center gap-3">
                  <span class="text-[10px] text-slate-500 font-mono">1</span>
                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={Number(draft().MaxActiveUploads) || 5}
                    onInput={(e) =>
                      updateDraftField("MaxActiveUploads", Number(e.currentTarget.value))
                    }
                    class="w-full accent-indigo-500 cursor-pointer"
                  />
                  <span class="text-[10px] text-slate-500 font-mono">30</span>
                </div>
                {/* Quick Concurrency Presets */}
                <div class="flex items-center gap-1.5 pt-1">
                  <span class="text-[10px] text-slate-500 font-semibold mr-1">Presets:</span>
                  <For each={CONCURRENCY_PRESETS}>
                    {(presetVal) => (
                      <button
                        type="button"
                        onClick={() => updateDraftField("MaxActiveUploads", presetVal)}
                        class={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                          (draft().MaxActiveUploads ?? 5) === presetVal
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                        }`}
                      >
                        {presetVal}
                        {presetVal === 5 ? " (Def)" : ""}
                      </button>
                    )}
                  </For>
                </div>
                <p class="text-[11px] text-slate-400 leading-relaxed">
                  Maximum concurrent host uploads in AutoMotion and manual upload queues. Additional
                  tasks wait in QUEUED state.
                </p>
                <SettingMeta
                  tomlKey="MaxActiveUploads"
                  def="5"
                  range="Min: 1 | Max: 30"
                  note="AutoMotion & manual queue"
                />
              </div>

              {/* 3. Global Download Rate Limit */}
              <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <label class="font-bold text-slate-200 block">
                      Global Download Speed Limit
                    </label>
                    <span class="text-[11px] text-slate-400">
                      Total bandwidth shared across all downloads
                    </span>
                  </div>
                  <span
                    class={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg border ${
                      currentDL() === 0
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                    }`}
                  >
                    {formatSpeed(currentDL())}
                  </span>
                </div>

                {/* Preset Pills */}
                <div class="flex flex-wrap gap-1.5 pt-1">
                  <For each={SPEED_PRESETS}>
                    {(preset) => (
                      <button
                        type="button"
                        onClick={() => updateDraftField("GlobalDownloadLimit", preset.value)}
                        class={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                          currentDL() === preset.value
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                        }`}
                      >
                        {preset.label}
                      </button>
                    )}
                  </For>
                </div>
                <SettingMeta
                  tomlKey="GlobalDownloadLimit"
                  def="0 (unlimited)"
                  range="0 (unlimited) | Bytes/sec"
                  note="e.g. 10485760 (10 MB/s)"
                />
              </div>

              {/* 4. Global Upload Rate Limit */}
              <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <label class="font-bold text-slate-200 block">Global Upload Speed Limit</label>
                    <span class="text-[11px] text-slate-400">
                      Total bandwidth shared across uploads &amp; seeding
                    </span>
                  </div>
                  <span
                    class={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg border ${
                      currentUL() === 0
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                    }`}
                  >
                    {formatSpeed(currentUL())}
                  </span>
                </div>

                {/* Preset Pills */}
                <div class="flex flex-wrap gap-1.5 pt-1">
                  <For each={SPEED_PRESETS}>
                    {(preset) => (
                      <button
                        type="button"
                        onClick={() => updateDraftField("GlobalUploadLimit", preset.value)}
                        class={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                          currentUL() === preset.value
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                        }`}
                      >
                        {preset.label}
                      </button>
                    )}
                  </For>
                </div>
                <SettingMeta
                  tomlKey="GlobalUploadLimit"
                  def="0 (unlimited)"
                  range="0 (unlimited) | Bytes/sec"
                  note="e.g. 5242880 (5 MB/s)"
                />
              </div>

              {/* 5. Streaming Upload Chunk Size */}
              <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 md:col-span-2">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label class="font-bold text-slate-200 block">
                      Upload Chunk Size (Multipart Buffer)
                    </label>
                    <p class="text-[11px] text-slate-400 leading-relaxed">
                      Multipart upload slice buffer size in bytes for cloud hosts (Google Drive, S3,
                      R2, OneDrive).
                    </p>
                  </div>
                  <span class="text-xs font-mono font-bold text-indigo-400 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 shrink-0">
                    {formatBytes(draft().ChunkSize || 33554432)} (
                    {(draft().ChunkSize || 33554432).toLocaleString()} bytes)
                  </span>
                </div>
                <div class="flex flex-wrap gap-2">
                  <For each={CHUNK_PRESETS}>
                    {(c) => (
                      <button
                        type="button"
                        onClick={() => updateDraftField("ChunkSize", c.bytes)}
                        class={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          (draft().ChunkSize || 33554432) === c.bytes
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "bg-slate-950 text-slate-400 hover:text-white border border-slate-800"
                        }`}
                      >
                        {c.label}
                      </button>
                    )}
                  </For>
                </div>
                <SettingMeta
                  tomlKey="ChunkSize"
                  def="33554432 (32 MB)"
                  range="Min: 5242880 (5 MB, S3 min part) | Max: 104857600 (100 MB)"
                  note="Cloud multipart slices"
                />
              </div>
            </div>
          </div>
          <BandwidthSchedulerCard />
          </div>
        );
      }}
    </Show>
  );
}
