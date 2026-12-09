import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  deleteModalOpenSignal,
  itemToDeleteSignal,
  isDeletingSignal,
  confirmDelete,
} from "../signals";

export function DeleteModal(): JSX.Element {
  return (
    <Show when={deleteModalOpenSignal.value && itemToDeleteSignal.value}>
      {(item) => (
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div class="text-center space-y-2">
              <div class="h-12 w-12 rounded-full bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto">
                {Icons.alertTriangle("w-6 h-6")}
              </div>
              <h3 class="text-base font-bold text-white">Delete Host Account?</h3>
              <p class="text-xs text-slate-400">
                Are you sure you want to remove{" "}
                <span class="font-bold text-slate-200">&quot;{item().title || "Unknown"}&quot;</span> from{" "}
                <span class="uppercase font-bold text-indigo-400">{item().hostname}</span> configuration?
              </p>
            </div>

            <div class="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingSignal.value}
                onClick={() => {
                  deleteModalOpenSignal.value = false;
                }}
                class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isDeletingSignal.value || !item().title}
                onClick={() => void confirmDelete()}
                class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-md transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <Show when={isDeletingSignal.value} fallback="Delete Account">
                  <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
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
                  <span>Deleting...</span>
                </Show>
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
