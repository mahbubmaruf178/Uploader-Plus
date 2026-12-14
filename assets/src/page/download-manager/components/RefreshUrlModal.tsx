import { Show, createEffect, createSignal, on, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import {
  refreshUrlTaskSignal,
  fetchTasks,
  showNotification,
} from "../signals";
import { formatBytes } from "../helpers";

export function RefreshUrlModal(): JSX.Element {
  const [refreshUrlInput, setRefreshUrlInput] = createSignal("");
  const [refreshRefererInput, setRefreshRefererInput] = createSignal("");
  const [refreshCookieInput, setRefreshCookieInput] = createSignal("");

  createEffect(
    on(
      () => refreshUrlTaskSignal.value?.id,
      () => {
        const task = refreshUrlTaskSignal.peek();
        if (task) {
          setRefreshUrlInput(task.url || "");
          setRefreshRefererInput("");
          setRefreshCookieInput("");
        }
      }
    )
  );

  const closeModal = () => {
    refreshUrlTaskSignal.value = null;
  };

  const handleConfirmRefreshUrl = async () => {
    const task = refreshUrlTaskSignal.peek();
    if (!task || !refreshUrlInput().trim()) return;
    try {
      const res = await ws.request("download/update_url", {
        id: task.id,
        url: refreshUrlInput().trim(),
        referer: refreshRefererInput().trim(),
        cookie: refreshCookieInput().trim(),
        resume: true,
      });
      if (res?.status !== "ok") {
        showNotification(res?.message || res?.error || "Failed updating download address", "error");
        return;
      }
      closeModal();
      showNotification(res?.message || "Download URL refreshed & resumed!");
      await fetchTasks();
    } catch (err: any) {
      showNotification(err?.message || "Failed updating download address", "error");
    }
  };

  return (
    <Show when={refreshUrlTaskSignal.value}>
      {(task) => (
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            class="bg-[#0D1424] border border-slate-800 rounded-2xl p-6 shadow-2xl w-full max-w-lg space-y-4 relative"
          >
            <div class="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 class="text-sm font-bold text-white flex items-center gap-2">
                  <span class="text-indigo-400 flex items-center">{Icons.refresh("w-4 h-4")}</span>
                  <span>Refresh Download Address</span>
                </h3>
                <p class="text-[11px] text-slate-400 mt-0.5">
                  Update an expired signed URL and resume from {formatBytes(task().downloaded || 0)}
                </p>
              </div>
              <button
                onClick={closeModal}
                class="text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
              >
                {Icons.close("w-4 h-4")}
              </button>
            </div>

            <div class="space-y-3">
              <div>
                <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  New Direct HTTP/HTTPS URL
                </label>
                <input
                  type="text"
                  value={refreshUrlInput()}
                  onInput={(e) => setRefreshUrlInput(e.currentTarget.value)}
                  placeholder="https://..."
                  class="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500"
                />
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Updated Referer (Optional)
                  </label>
                  <input
                    type="text"
                    value={refreshRefererInput()}
                    onInput={(e) => setRefreshRefererInput(e.currentTarget.value)}
                    placeholder="https://..."
                    class="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-[11px] font-mono outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Updated Cookie (Optional)
                  </label>
                  <input
                    type="text"
                    value={refreshCookieInput()}
                    onInput={(e) => setRefreshCookieInput(e.currentTarget.value)}
                    placeholder="session=..."
                    class="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-[11px] font-mono outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            <div class="flex justify-end gap-2.5 pt-2">
              <button
                onClick={closeModal}
                class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConfirmRefreshUrl()}
                class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/20"
              >
                Save URL & Resume
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
