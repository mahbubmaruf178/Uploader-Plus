import { For, type JSX } from "solid-js";
import { updateDraftField } from "../../signals";
import { SettingMeta, formatBytes } from "../../helpers";

const CHUNK_PRESETS = [
  { label: "5 MB (S3 Min)", bytes: 5242880 },
  { label: "16 MB", bytes: 16777216 },
  { label: "32 MB (Default)", bytes: 33554432 },
  { label: "64 MB", bytes: 67108864 },
  { label: "100 MB (Max)", bytes: 104857600 },
];

function ChunkSizeHeader(props: { chunkSize: number }): JSX.Element {
  return (
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div>
        <label class="font-bold text-slate-200 block">Upload Chunk Size (Multipart Buffer)</label>
        <p class="text-[11px] text-slate-400 leading-relaxed">
          Multipart upload slice buffer size in bytes for cloud hosts (Google Drive, S3, R2,
          OneDrive).
        </p>
      </div>
      <span class="text-xs font-mono font-bold text-indigo-400 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 shrink-0">
        {formatBytes(props.chunkSize)} ({props.chunkSize.toLocaleString()} bytes)
      </span>
    </div>
  );
}

function ChunkPresetButtons(props: { size: number }): JSX.Element {
  return (
    <div class="flex flex-wrap gap-2">
      <For each={CHUNK_PRESETS}>
        {(c) => (
          <button
            type="button"
            onClick={() => updateDraftField("ChunkSize", c.bytes)}
            class={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              props.size === c.bytes
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-slate-950 text-slate-400 hover:text-white border border-slate-800"
            }`}
          >
            {c.label}
          </button>
        )}
      </For>
    </div>
  );
}

export function UploadChunkSizeCard(props: { chunkSize?: number }): JSX.Element {
  const size = () => props.chunkSize || 33554432;
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 md:col-span-2">
      <ChunkSizeHeader chunkSize={size()} />
      <ChunkPresetButtons size={size()} />
      <SettingMeta
        tomlKey="ChunkSize"
        def="33554432 (32 MB)"
        range="Min: 5242880 (5 MB, S3 min part) | Max: 104857600 (100 MB)"
        note="Cloud multipart slices"
      />
    </div>
  );
}
