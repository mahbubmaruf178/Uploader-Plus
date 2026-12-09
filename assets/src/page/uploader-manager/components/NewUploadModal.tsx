import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { providersSignal } from "@/lib/providers";
import { formatBytes } from "../helpers";
import {
  showAddModalSignal,
  uploadModeSignal,
  directUrlSignal,
  directFileNameSignal,
  targetAccountTitleSignal,
  targetFolderIdSignal,
  localFilesSignal,
  selectedHostFileSignal,
  targetHostProviderSignal,
  loadingSignal,
  errorSignal,
  handleStartUpload,
  handleStartURLUpload,
} from "../signals";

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

export default function NewUploadModal(): JSX.Element {
  const onClose = () => {
    showAddModalSignal.value = false;
    errorSignal.value = null;
  };

  const isZeroDisk = () => ZERO_DISK_HOSTS.has(targetHostProviderSignal.value.toLowerCase());

  return (
    <Show when={showAddModalSignal.value}>
      <div class="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn">
        <div class="bg-[#0D1424] border border-slate-800 rounded-2xl p-6 shadow-2xl w-full max-w-lg space-y-5">
          <div class="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 class="text-sm font-bold text-white">Start New Cloud Upload</h2>
            <button
              type="button"
              onClick={onClose}
              class="text-slate-400 hover:text-white p-1 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {Icons.close("w-4 h-4")}
            </button>
          </div>

          {/* Mode Toggle: Local File vs Direct URL (Zero-Disk Mirroring) */}
          <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                uploadModeSignal.value = "local";
                errorSignal.value = null;
              }}
              class={`px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                uploadModeSignal.value === "local"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Local File
            </button>
            <button
              type="button"
              onClick={() => {
                uploadModeSignal.value = "url";
                errorSignal.value = null;
              }}
              class={`px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                uploadModeSignal.value === "url"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <span>Direct URL Stream</span>
              <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] uppercase">
                Zero-Disk
              </span>
            </button>
          </div>

          <Show when={errorSignal.value}>
            <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              {Icons.alertTriangle("w-4 h-4 shrink-0")}
              <span>{errorSignal.value}</span>
            </div>
          </Show>

          <div class="space-y-4">
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Target Host Provider
                </label>
                <Show when={uploadModeSignal.value === "url"}>
                  <span
                    class={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                      isZeroDisk()
                        ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
                        : "bg-amber-500/10 text-amber-300 border-amber-500/25"
                    }`}
                  >
                    {isZeroDisk() ? "Pure Zero-Disk io.Pipe" : "Temp-Buffered Mirror"}
                  </span>
                </Show>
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
                    <option
                      value={prov.id}
                      selected={prov.id === targetHostProviderSignal.value}
                    >
                      {prov.display_name}
                    </option>
                  )}
                </For>
              </select>
            </div>

            <Show
              when={uploadModeSignal.value === "url"}
              fallback={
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
                    <select
                      value={selectedHostFileSignal.value}
                      onChange={(e) => {
                        selectedHostFileSignal.value = e.currentTarget.value;
                      }}
                      class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono truncate focus:outline-none focus:border-indigo-500"
                    >
                      <For each={localFilesSignal.value}>
                        {(f) => (
                          <option
                            value={f.path}
                            selected={f.path === selectedHostFileSignal.value}
                          >
                            {f.name} ({formatBytes(f.size)})
                          </option>
                        )}
                      </For>
                    </select>
                  </Show>
                </div>
              }
            >
              <div class="space-y-3">
                <div>
                  <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Direct HTTP / HTTPS Source URL
                  </label>
                  <input
                    type="url"
                    value={directUrlSignal.value}
                    onInput={(e) => {
                      directUrlSignal.value = e.currentTarget.value;
                    }}
                    placeholder="https://example.com/path/video.mp4"
                    class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <p class="text-[11px] text-slate-400 mt-1">
                    Streams directly into cloud storage via an in-memory pipe without consuming
                    local disk space on Google Drive, OneDrive, R2, S3, Storj, Dropbox, Streamtape,
                    and VOE.
                  </p>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Custom Filename (Optional)
                    </label>
                    <input
                      type="text"
                      value={directFileNameSignal.value}
                      onInput={(e) => {
                        directFileNameSignal.value = e.currentTarget.value;
                      }}
                      placeholder="Auto-detected from URL"
                      class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Account Title (Optional)
                    </label>
                    <input
                      type="text"
                      value={targetAccountTitleSignal.value}
                      onInput={(e) => {
                        targetAccountTitleSignal.value = e.currentTarget.value;
                      }}
                      placeholder="Default configured account"
                      class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Destination Folder ID / Path (Optional)
                  </label>
                  <input
                    type="text"
                    value={targetFolderIdSignal.value}
                    onInput={(e) => {
                      targetFolderIdSignal.value = e.currentTarget.value;
                    }}
                    placeholder="Leave empty for root folder"
                    class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </Show>
          </div>

          <div class="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                void (uploadModeSignal.value === "url"
                  ? handleStartURLUpload()
                  : handleStartUpload())
              }
              disabled={
                loadingSignal.value ||
                (uploadModeSignal.value === "local"
                  ? localFilesSignal.value.length === 0
                  : directUrlSignal.value.trim() === "")
              }
              class="flex-1 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all disabled:opacity-40 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Show
                when={loadingSignal.value}
                fallback={
                  <>
                    {Icons.cloudUpload("w-4 h-4")}
                    <span>
                      {uploadModeSignal.value === "url"
                        ? "Stream URL to Cloud"
                        : "Start Host Upload"}
                    </span>
                  </>
                }
              >
                <svg class="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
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
                <span>Initiating...</span>
              </Show>
            </button>
            <button
              type="button"
              onClick={onClose}
              class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
