import { For, Show, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { fileStore, actions } from "../signals";
import { formatBytes, joinPath } from "../helpers";
import { setSharedClipboard } from "@/page/video-file-manager/signals";

export default function BatchActionBar(): JSX.Element {
  const [showHostMenu, setShowHostMenu] = createSignal(false);

  const count = () => fileStore.selectedFiles.value.length;

  const handleBatchHostUpload = (providerId: string) => {
    setShowHostMenu(false);
    actions.batchUploadToHost(providerId);
  };

  const handleBatchCopyToCloud = () => {
    const items = fileStore.selectedItems.value.filter((f) => f.type !== "folder");
    if (items.length === 0) {
      actions.showToast("No files selected to copy", "warning");
      return;
    }
    const first = items[0];
    const fullPath = first.path || joinPath(fileStore.currentPath.value, first.name);
    setSharedClipboard({
      mode: "copy",
      srcHostname: "local",
      srcAccountTitle: "Local Disk",
      fileId: fullPath,
      fileName: first.name,
      fileSize: first.size,
      item: first,
    });
    actions.showToast(
      `Copied "${first.name}" — Open Cloud Files and click Paste into any folder!`,
      "success"
    );
  };

  return (
    <Show when={count() > 0}>
      <div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 animate-slideUp">
        <div class="bg-[#0D1424]/90 backdrop-blur-xl border border-indigo-500/30 shadow-2xl shadow-indigo-950/50 rounded-2xl px-5 py-3 flex items-center gap-4 text-xs select-none">
          {/* Count badge */}
          <div class="flex items-center gap-2 pr-3 border-r border-slate-700/80">
            <span class="w-6 h-6 rounded-full bg-indigo-600 text-white font-mono font-bold flex items-center justify-center text-[11px]">
              {count()}
            </span>
            <div class="flex flex-col">
              <span class="font-bold text-slate-200">Selected</span>
              <span class="text-[10px] text-slate-400 font-mono">
                {formatBytes(fileStore.selectedTotalSize.value)}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div class="flex items-center gap-2">
            {/* Copy to Cloud Host Button */}
            <button
              onClick={handleBatchCopyToCloud}
              class="px-3.5 py-2 rounded-xl font-bold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 transition-all flex items-center gap-1.5 cursor-pointer"
              title="Copy selected file to clipboard — paste into any folder on Cloud Files"
            >
              <span class="inline-flex">{Icons.copy("w-3.5 h-3.5")}</span>
              <span>Copy to Cloud</span>
            </button>

            {/* Batch Upload to Host */}
            <div class="relative">
              <button
                onClick={() => setShowHostMenu((v) => !v)}
                class="px-3.5 py-2 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <span class="inline-flex">{Icons.cloudUpload("w-3.5 h-3.5")}</span>
                <span>Upload to Host</span>
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </button>

              <Show when={showHostMenu()}>
                <div class="absolute bottom-full mb-2 left-0 w-52 bg-[#0D1424] border border-slate-700 rounded-xl shadow-2xl py-1.5 z-50 animate-fadeIn">
                  <div class="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Target Cloud Host
                  </div>
                  <For each={fileStore.configuredProviders.value}>
                    {(p) => (
                      <button
                        onClick={() => handleBatchHostUpload(p.id)}
                        class="w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-800 text-slate-200 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <span class="inline-flex">
                          {typeof p.icon === "function" ? p.icon("w-3.5 h-3.5") : p.icon}
                        </span>
                        <span class="truncate">{p.label}</span>
                      </button>
                    )}
                  </For>
                  <Show when={fileStore.configuredProviders.value.length === 0}>
                    <div class="px-3 py-2 text-[11px] text-slate-400 italic">No hosts configured</div>
                  </Show>
                </div>
              </Show>
            </div>

            {/* Batch Delete */}
            <button
              onClick={() => actions.openModal("batchDelete")}
              class="px-3.5 py-2 rounded-xl font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span class="inline-flex">{Icons.trash("w-3.5 h-3.5")}</span>
              <span>Delete ({count()})</span>
            </button>

            {/* Clear Selection */}
            <button
              onClick={actions.clearSelection}
              title="Deselect all"
              class="p-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
