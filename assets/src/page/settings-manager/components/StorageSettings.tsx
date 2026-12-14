import { Show, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  draftSettingsSignal,
  updateDraftField,
  resolvedDirSignal,
  diskInfoSignal,
  activeTabSignal,
} from "../signals";
import { formatBytes, SettingMeta } from "../helpers";

export default function StorageSettings(): JSX.Element {
  const [copied, setCopied] = createSignal(false);

  const freeBytes = () => diskInfoSignal.value?.free_bytes || 0;
  const totalBytes = () => diskInfoSignal.value?.total_bytes || 0;
  const usedPercent = () => {
    const total = totalBytes();
    const free = freeBytes();
    return total > 0 ? ((total - free) / total) * 100 : 0;
  };

  const handleCopyPath = () => {
    const dir = resolvedDirSignal.value;
    if (dir) {
      void navigator.clipboard.writeText(dir);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Show when={draftSettingsSignal.value}>
      {(draft) => (
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
          {/* Section Header */}
          <div class="flex items-start justify-between pb-4 border-b border-slate-800">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0 text-emerald-400">
                {Icons.folder("w-5 h-5")}
              </div>
              <div>
                <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                  Storage &amp; Directory Paths
                </h2>
                <p class="text-xs text-slate-400 mt-0.5">
                  Primary download destination, disk space allocation, and post-transfer cleanup
                </p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shrink-0 hidden sm:inline-block">
              Local Storage
            </span>
          </div>

          {/* Settings Grid */}
          <div class="space-y-5 text-xs">
            {/* 1. Download Path Configuration */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <label class="font-bold text-slate-200 block">Primary Downloads Directory</label>
                <SettingMeta
                  tomlKey="DownloadPath"
                  def="'UploaderPlus'"
                  range="Min: 1 char | Valid OS path"
                  note="Relative to user Downloads or Absolute"
                />
              </div>
              <p class="text-[11px] text-slate-400 leading-relaxed">
                Local directory where downloaded files and torrents are stored. Relative paths (e.g.{" "}
                <span class="font-mono text-indigo-300">UploaderPlus</span>) resolve inside your
                user Downloads folder. Absolute paths (e.g.{" "}
                <span class="font-mono text-indigo-300">D:/Downloads</span>) can also be used.
              </p>
              <input
                type="text"
                value={draft().DownloadPath ?? ""}
                onInput={(e) => updateDraftField("DownloadPath", e.currentTarget.value)}
                onBlur={(e) => {
                  if (!e.currentTarget.value.trim()) {
                    updateDraftField("DownloadPath", "UploaderPlus");
                  }
                }}
                class="w-full py-2.5 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
                placeholder="UploaderPlus"
              />

              {/* Resolved Real Disk Location Preview */}
              <div class="pt-2 border-t border-slate-800/60">
                <div class="flex items-center justify-between mb-1">
                  <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Resolved Absolute Disk Location
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyPath}
                    class="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Show
                      when={copied()}
                      fallback={
                        <span class="flex items-center gap-1">
                          {Icons.copy("w-3.5 h-3.5")} Copy Path
                        </span>
                      }
                    >
                      <span class="flex items-center gap-1 text-emerald-400">
                        {Icons.check("w-3.5 h-3.5")} Path Copied
                      </span>
                    </Show>
                  </button>
                </div>
                <div class="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 font-mono text-[11px] text-emerald-400 break-all select-all">
                  {resolvedDirSignal.value || "Resolving directory..."}
                </div>
              </div>
            </div>

            {/* 2. Live Disk Space Meter */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2.5">
              <div class="flex items-center justify-between">
                <span class="font-bold text-slate-200">Disk Space Capacity</span>
                <span class="text-xs font-mono font-bold text-emerald-400">
                  {formatBytes(freeBytes())} free
                </span>
              </div>

              {/* Progress Bar */}
              <div class="w-full h-2 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
                <div
                  class={`h-full rounded-full transition-all duration-700 ${
                    usedPercent() > 90
                      ? "bg-rose-500 shadow-sm shadow-rose-500/50"
                      : usedPercent() > 75
                      ? "bg-amber-500 shadow-sm shadow-amber-500/50"
                      : "bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-400"
                  }`}
                  style={{ width: `${Math.max(2, Math.min(100, usedPercent()))}%` }}
                />
              </div>

              <div class="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                <span>{usedPercent() > 0 ? usedPercent().toFixed(1) : 0}% used</span>
                <span>Total: {totalBytes() > 0 ? formatBytes(totalBytes()) : "Drive"}</span>
              </div>
            </div>

            {/* 3. Post-Download & Organization Options */}
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Auto Create Category Folders */}
              <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-slate-200 block">Category Subfolders</span>
                    <label class="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={draft().AutoCreateFolder === true}
                        onChange={(e) =>
                          updateDraftField("AutoCreateFolder", e.currentTarget.checked)
                        }
                        class="sr-only peer"
                      />
                      <div class="w-11 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
                    </label>
                  </div>
                  <p class="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    Automatically create an isolated subfolder for multi-file downloads.
                  </p>
                </div>
                <SettingMeta tomlKey="AutoCreateFolder" def="false" range="true | false" />
              </div>

              {/* Delete Local File After Upload */}
              <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-slate-200 block">Delete After Upload</span>
                    <label class="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={draft().DeleteAfterUpload === true}
                        onChange={(e) =>
                          updateDraftField("DeleteAfterUpload", e.currentTarget.checked)
                        }
                        class="sr-only peer"
                      />
                      <div class="w-11 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
                    </label>
                  </div>
                  <p class="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    Automatically delete local file after AutoMotion completes host upload to free
                    local disk space.
                  </p>
                </div>
                <SettingMeta
                  tomlKey="DeleteAfterUpload"
                  def="false"
                  range="true | false"
                  note="Frees disk space"
                />
              </div>
            </div>

            {/* Web Console Access Credentials Shortcut */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
                  {Icons.lock("w-4 h-4")}
                </div>
                <div>
                  <span class="font-bold text-slate-200 block">
                    Web Console Access Credentials
                  </span>
                  <p class="text-[11px] text-slate-400 leading-relaxed">
                    Signed in as{" "}
                    <span class="font-mono text-indigo-300">
                      {draft().AuthUsername || "admin"}
                    </span>
                    . Change your username or password securely in the Security &amp; Account tab.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  activeTabSignal.value = "SECURITY";
                }}
                class="px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/35 text-indigo-300 text-xs font-bold transition-all shrink-0 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
              >
                <span>Manage Credentials</span>
                {Icons.chevronRight("w-3.5 h-3.5")}
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
