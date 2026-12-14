import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  contextMenuSignal,
  selectedTaskIdSignal,
  handleCancelUpload,
  handleRetryUpload,
  handleDeleteUpload,
  showToast,
} from "../signals";
import { canRetryUpload } from "../helpers";

export default function ContextMenu(): JSX.Element {
  const closeMenu = () => {
    contextMenuSignal.value = null;
  };

  return (
    <Show when={contextMenuSignal.value?.task ? contextMenuSignal.value : null}>
      {(menu) => {
        const task = () => menu().task;
        const isSelected = () => selectedTaskIdSignal.value === task().id;

        const onToggleDetails = () => {
          selectedTaskIdSignal.value = isSelected() ? null : task().id;
          closeMenu();
        };

        const onCopyUrl = () => {
          const url = task().resultUrl;
          if (url) {
            void navigator.clipboard.writeText(url);
            showToast("Watch URL copied to clipboard!");
          }
          closeMenu();
        };

        const onPauseCancel = () => {
          handleCancelUpload(task());
          closeMenu();
        };

        const onRetry = () => {
          handleRetryUpload(task());
          closeMenu();
        };

        const onDelete = () => {
          void handleDeleteUpload(task());
          closeMenu();
        };

        return (
          <div
            style={{
              position: "fixed",
              left: `${menu().x}px`,
              top: `${menu().y}px`,
              "z-index": 100,
            }}
            class="w-56 bg-[#0D1424] border border-slate-700/80 rounded-xl shadow-2xl py-1.5 text-xs text-slate-200 select-none animate-fadeIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="px-3 py-1.5 border-b border-slate-800 text-[10px] font-bold text-slate-400 truncate">
              {task().name}
            </div>

            <button
              onClick={onToggleDetails}
              class="w-full px-3 py-2 text-left hover:bg-indigo-500/15 text-indigo-300 font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span class="inline-flex">{Icons.info("w-3.5 h-3.5")}</span>
              <span>{isSelected() ? "Hide Details" : "Show Details"}</span>
            </button>

            <Show when={task().status === "UPLOADING" || task().status === "QUEUED"}>
              <button
                onClick={onPauseCancel}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 text-amber-300 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span class="inline-flex">{Icons.pause("w-3.5 h-3.5 text-amber-400")}</span>
                <span>Pause / Cancel Upload</span>
              </button>
            </Show>

            <Show when={canRetryUpload(task())}>
              <button
                onClick={onRetry}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 text-indigo-300 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span class="inline-flex">{Icons.refresh("w-3.5 h-3.5 text-indigo-400")}</span>
                <span>Retry Upload</span>
              </button>
            </Show>

            <Show when={task().resultUrl}>
              <button
                onClick={onCopyUrl}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span class="inline-flex">{Icons.copy("w-3.5 h-3.5 text-slate-400")}</span>
                <span>Copy Watch URL</span>
              </button>
            </Show>

            <div class="border-t border-slate-800 my-1" />

            <button
              onClick={onDelete}
              class="w-full px-3 py-2 text-left hover:bg-rose-500/15 text-rose-400 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span class="inline-flex">{Icons.trash("w-3.5 h-3.5")}</span>
              <span>Delete Task</span>
            </button>
          </div>
        );
      }}
    </Show>
  );
}
