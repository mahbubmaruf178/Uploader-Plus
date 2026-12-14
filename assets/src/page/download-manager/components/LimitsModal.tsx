import { For, createSignal, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import { showLimitsModalSignal, showNotification } from "../signals";

const PRESETS = [
  { label: "Unlimited", dl: 0, ul: 0 },
  { label: "1 MB/s", dl: 1024, ul: 512 },
  { label: "5 MB/s", dl: 5120, ul: 2048 },
  { label: "10 MB/s", dl: 10240, ul: 5120 },
] as const;

const MAX_ACTIVE_PRESETS = [1, 3, 5, 10] as const;

export function LimitsModal(): JSX.Element {
  const [dlLimitKB, setDlLimitKB] = createSignal(0);
  const [ulLimitKB, setUlLimitKB] = createSignal(0);
  const [maxActiveDL, setMaxActiveDL] = createSignal(5);
  const [loadingLimits, setLoadingLimits] = createSignal(true);

  onMount(() => {
    let active = true;
    void (async () => {
      try {
        const res = await ws.request("settings/get", {});
        if (active && res?.status === "ok" && res.settings) {
          const s = res.settings;
          if (typeof s.GlobalDownloadLimit === "number" && s.GlobalDownloadLimit >= 0) {
            setDlLimitKB(Math.round(s.GlobalDownloadLimit / 1024));
          }
          if (typeof s.GlobalUploadLimit === "number" && s.GlobalUploadLimit >= 0) {
            setUlLimitKB(Math.round(s.GlobalUploadLimit / 1024));
          }
          if (typeof s.MaxActiveDownloads === "number" && s.MaxActiveDownloads > 0) {
            setMaxActiveDL(Math.max(1, Math.min(50, Math.round(s.MaxActiveDownloads))));
          }
        }
      } catch (_) {
        // Keep defaults if settings/get fails
      } finally {
        if (active) setLoadingLimits(false);
      }
    })();
    return () => {
      active = false;
    };
  });

  const closeModal = () => {
    showLimitsModalSignal.value = false;
  };

  const handleSaveLimits = async () => {
    if (loadingLimits()) return;
    try {
      const safeDlKB = Math.max(0, Number(dlLimitKB()) || 0);
      const safeUlKB = Math.max(0, Number(ulLimitKB()) || 0);
      const res = await ws.request("download/set_limits", {
        downloadLimit: safeDlKB * 1024,
        uploadLimit: safeUlKB * 1024,
        maxActiveDownloads: Math.max(1, Math.min(50, Number(maxActiveDL()) || 5)),
      });
      if (res?.status !== "ok") {
        showNotification(res?.message || res?.error || "Failed updating speed limits", "error");
        return;
      }
      closeModal();
      showNotification("Bandwidth & queue limits updated!");
    } catch (err: any) {
      showNotification(err?.message || "Failed updating speed limits", "error");
    }
  };

  return (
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
        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
          <h2 class="text-sm font-bold text-white flex items-center gap-2">
            <span class="text-indigo-400 flex items-center">{Icons.settings("w-4 h-4")}</span>
            <span>Global Bandwidth Speed Limiter</span>
          </h2>
          <button
            onClick={closeModal}
            class="text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        <div class="space-y-2">
          <span class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Quick Speed Presets
          </span>
          <div class="grid grid-cols-4 gap-2">
            <For each={PRESETS}>
              {(preset) => (
                <button
                  type="button"
                  onClick={() => {
                    setDlLimitKB(preset.dl);
                    setUlLimitKB(preset.ul);
                  }}
                  class="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-mono font-bold text-indigo-300 transition-colors"
                >
                  {preset.label}
                </button>
              )}
            </For>
          </div>
        </div>

        <div class="space-y-3">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Max Download Speed (KB/s, 0 = Unlimited)
            </label>
            <input
              type="number"
              min="0"
              disabled={loadingLimits()}
              value={dlLimitKB()}
              onInput={(e) => setDlLimitKB(Math.max(0, Number(e.currentTarget.value) || 0))}
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500 disabled:opacity-50"
            />
          </div>
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Max Upload / Seed Speed (KB/s, 0 = Unlimited)
            </label>
            <input
              type="number"
              min="0"
              disabled={loadingLimits()}
              value={ulLimitKB()}
              onInput={(e) => setUlLimitKB(Math.max(0, Number(e.currentTarget.value) || 0))}
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500 disabled:opacity-50"
            />
          </div>
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Max Active Downloads Queue Ceiling
              </label>
              <div class="flex items-center gap-1">
                <For each={MAX_ACTIVE_PRESETS}>
                  {(pv) => (
                    <button
                      type="button"
                      onClick={() => setMaxActiveDL(pv)}
                      class={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors ${
                        maxActiveDL() === pv
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                      }`}
                    >
                      {pv}
                      {pv === 5 ? " (Def)" : ""}
                    </button>
                  )}
                </For>
              </div>
            </div>
            <input
              type="number"
              min="1"
              max="50"
              value={maxActiveDL()}
              onInput={(e) =>
                setMaxActiveDL(Math.max(1, Math.min(50, Number(e.currentTarget.value) || 5)))
              }
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500"
            />
            <p class="text-[10px] text-slate-500 mt-1">
              Controls how many downloads run simultaneously (default: 5). Extra downloads remain in
              QUEUED state.
            </p>
          </div>
        </div>

        <div class="flex gap-3 pt-2">
          <button
            disabled={loadingLimits()}
            onClick={() => void handleSaveLimits()}
            class="flex-1 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 cursor-pointer"
          >
            {loadingLimits() ? "Loading Current Limits..." : "Apply Limits & Queue"}
          </button>
          <button
            onClick={closeModal}
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
