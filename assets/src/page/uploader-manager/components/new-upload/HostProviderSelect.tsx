import { For, Show, type JSX } from "solid-js";
import { providersSignal } from "@/lib/providers";
import { formatBytes } from "../../helpers";
import {
  localFilesSignal,
  selectedHostFileSignal,
  targetHostProviderSignal,
  uploadModeSignal,
} from "../../signals";

const ZERO_DISK_HOSTS = new Set([
  "google_drive",
  "onedrive",
  "cloudflare_r2",
  "s3",
  "storj",
  "dropbox",
  "streamtape",
  "voe",
]);

function ZeroDiskBadge(): JSX.Element {
  const isZeroDisk = () => ZERO_DISK_HOSTS.has(targetHostProviderSignal.value.toLowerCase());
  const badgeClass = () =>
    isZeroDisk()
      ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
      : "bg-amber-500/10 text-amber-300 border-amber-500/25";

  return (
    <Show when={uploadModeSignal.value === "url"}>
      <span class={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badgeClass()}`}>
        {isZeroDisk() ? "Pure Zero-Disk io.Pipe" : "Temp-Buffered Mirror"}
      </span>
    </Show>
  );
}

export function HostProviderSelect(): JSX.Element {
  return (
    <div>
      <div class="flex items-center justify-between mb-1.5">
        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          Target Host Provider
        </label>
        <ZeroDiskBadge />
      </div>
      <select
        value={targetHostProviderSignal.value}
        onChange={(e) => {
          targetHostProviderSignal.value = e.currentTarget.value;
        }}
        class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-semibold focus:outline-none focus:border-indigo-500"
      >
        <For each={providersSignal.value}>
          {(prov) => (
            <option value={prov.id} selected={prov.id === targetHostProviderSignal.value}>
              {prov.display_name}
            </option>
          )}
        </For>
      </select>
    </div>
  );
}

function LocalFileSelectDropdown(): JSX.Element {
  return (
    <select
      value={selectedHostFileSignal.value}
      onChange={(e) => {
        selectedHostFileSignal.value = e.currentTarget.value;
      }}
      class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono truncate focus:outline-none focus:border-indigo-500"
    >
      <For each={localFilesSignal.value}>
        {(f) => (
          <option value={f.path} selected={f.path === selectedHostFileSignal.value}>
            {f.name} ({formatBytes(f.size)})
          </option>
        )}
      </For>
    </select>
  );
}

export function LocalFilePicker(): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
        Select Local File
      </label>
      <Show
        when={localFilesSignal.value.length > 0}
        fallback={
          <p class="text-xs text-slate-500 italic p-3 bg-slate-900 rounded-xl border border-slate-800">
            No downloaded files found in downloads directory.
          </p>
        }
      >
        <LocalFileSelectDropdown />
      </Show>
    </div>
  );
}
