import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { useAddDownload, type AddDownloadController } from "./add-modal/useAddDownload";
import { HttpTab } from "./add-modal/HttpTab";
import { TorrentTab } from "./add-modal/TorrentTab";
import { AdvancedOptions } from "./add-modal/AdvancedOptions";
import { RedownloadPrompt } from "./add-modal/RedownloadPrompt";
import type { AddMode } from "./add-modal/types";

const ADD_MODES: { id: AddMode; label: string; icon: (cls?: string) => JSX.Element }[] = [
  { id: "http", label: "HTTP/HTTPS", icon: Icons.globe },
  { id: "torrent", label: "Magnet", icon: Icons.magnet },
  { id: "file", label: ".torrent", icon: Icons.folder },
];

function getSubmitLabel(ctrl: AddDownloadController): string {
  if (ctrl.loading()) return "Submitting...";
  if (ctrl.addMode() === "http" && ctrl.urlLinesCount() > 1) {
    return `Start ${ctrl.urlLinesCount()} Downloads`;
  }
  if (ctrl.addMode() === "torrent" && ctrl.magnetLinesCount() > 1) {
    return `Add ${ctrl.magnetLinesCount()} Magnets`;
  }
  if (ctrl.addMode() === "file" && ctrl.selectedFiles().length > 1) {
    return `Add ${ctrl.selectedFiles().length} Torrents`;
  }
  return "Start Download";
}

export function AddDownloadModal(): JSX.Element {
  const ctrl = useAddDownload();

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) ctrl.closeModal();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        class="bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden max-h-[85dvh] relative"
      >
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0 bg-[#0D1424]">
          <h2 class="text-sm font-bold text-white flex items-center gap-2">
            <span>Create New Download Task</span>
          </h2>
          <button
            onClick={ctrl.closeModal}
            class="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        <div class="p-5 overflow-y-auto scrollbar-thin space-y-5 flex-1">
          <Show when={ctrl.error()}>
            <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
              {ctrl.error()}
            </div>
          </Show>

          <div class="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <For each={ADD_MODES}>
              {(tab) => (
                <button
                  type="button"
                  onClick={() => ctrl.setAddMode(tab.id)}
                  class={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    ctrl.addMode() === tab.id
                      ? "bg-indigo-600 text-white shadow"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <span class="inline-flex">{tab.icon("w-3.5 h-3.5")}</span>
                  <span>{tab.label}</span>
                </button>
              )}
            </For>
          </div>

          <Show when={ctrl.addMode() === "http"}>
            <HttpTab ctrl={ctrl} />
          </Show>

          <Show when={ctrl.addMode() === "torrent" || ctrl.addMode() === "file"}>
            <TorrentTab ctrl={ctrl} mode={ctrl.addMode() as "torrent" | "file"} />
          </Show>

          <AdvancedOptions ctrl={ctrl} />
        </div>

        <div class="px-5 py-4 border-t border-slate-800 bg-[#0D1424] flex gap-3 shrink-0">
          <button
            onClick={() => void ctrl.handleAddDownload()}
            disabled={ctrl.loading()}
            class="flex-1 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all disabled:opacity-40"
          >
            {getSubmitLabel(ctrl)}
          </button>
          <button
            onClick={ctrl.closeModal}
            class="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>

      <Show when={ctrl.redownloadPrompt()}>
        {(prompt) => (
          <RedownloadPrompt
            prompt={prompt()}
            loading={ctrl.loading()}
            onCancel={ctrl.handleCancelRedownload}
            onConfirm={() => void ctrl.handleConfirmRedownload()}
          />
        )}
      </Show>
    </div>
  );
}
