import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  deleteTargetSignal,
  deleteDiskFilesSignal,
  confirmDeleteTask,
} from "../signals";

export function DeleteConfirmModal(): JSX.Element {
  const closeModal = () => {
    deleteTargetSignal.value = null;
  };

  return (
    <Show when={deleteTargetSignal.value}>
      {(target) => (
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            class="bg-[#0D1424] border border-slate-800 rounded-2xl p-6 shadow-2xl w-full max-w-md space-y-4 relative"
          >
            <div class="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 class="text-sm font-bold text-white flex items-center gap-2">
                <span class="text-rose-400 flex items-center">{Icons.trash("w-4 h-4")}</span>
                <span>Remove Download Task</span>
              </h3>
              <button
                onClick={closeModal}
                class="text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
              >
                {Icons.close("w-4 h-4")}
              </button>
            </div>

            <p class="text-xs text-slate-300 leading-relaxed break-all">
              Are you sure you want to remove <strong class="text-white">{target().name}</strong>?
            </p>

            <label class="flex items-center gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={deleteDiskFilesSignal.value}
                onChange={(e) => {
                  deleteDiskFilesSignal.value = e.currentTarget.checked;
                }}
                class="w-4 h-4 accent-rose-500 rounded"
              />
              <span class="text-xs font-semibold text-rose-300">
                Also permanently delete downloaded files from hard disk
              </span>
            </label>

            <div class="flex justify-end gap-2.5 pt-2">
              <button
                onClick={closeModal}
                class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmDeleteTask()}
                class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/20 transition-all"
              >
                {deleteDiskFilesSignal.value ? "Delete Task + Disk Files" : "Remove from Queue"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
