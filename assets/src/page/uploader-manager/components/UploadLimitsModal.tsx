import { For, createSignal, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import { showLimitsModalSignal, showToast } from "../signals";

const UPLOAD_SPEED_PRESETS = [
  { label: "Unlimited", ul: 0 },
  { label: "512 KB/s", ul: 512 },
  { label: "2 MB/s", ul: 2048 },
  { label: "5 MB/s", ul: 5120 },
  { label: "10 MB/s", ul: 10240 },
] as const;

const MAX_ACTIVE_PRESETS = [1, 3, 5, 10] as const;

export default function UploadLimitsModal(): JSX.Element {
  const [ulLimitKB, setUlLimitKB] = createSignal(0);
  const [maxActiveUL, setMaxActiveUL] = createSignal(5);
  const [loadingLimits, setLoadingLimits] = createSignal(true);
  const [saving, setSaving] = createSignal(false);

  onMount(() => {
    let active = true;
    void (async () => {
      try {
        const res = await ws.request("settings/get", {});
        if (active && res?.status === "ok" && res.settings) {
          const s = res.settings;
          if (typeof s.GlobalUploadLimit === "number" && s.GlobalUploadLimit >= 0) {
            setUlLimitKB(Math.round(s.GlobalUploadLimit / 1024));
          }
          if (typeof s.MaxActiveUploads === "number" && s.MaxActiveUploads > 0) {
            setMaxActiveUL(Math.max(1, Math.min(50, Math.round(s.MaxActiveUploads))));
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
    if (loadingLimits() || saving()) return;
    setSaving(true);
    try {
      const safeUlKB = Math.max(0, Number(ulLimitKB()) || 0);
      const safeMaxUL = Math.max(1, Math.min(50, Math.round(Number(maxActiveUL()) || 5)));
      const res = await ws.request("upload/set-limits", {
        uploadLimit: safeUlKB * 1024,
        maxActiveUploads: safeMaxUL,
      });
      if (res?.status !== "ok") {
        showToast(res?.message || res?.error || "Failed updating upload limits", "error");
        return;
      }
      closeModal();
      showToast("Upload speed & queue limits updated!");
    } catch (err: any) {
      showToast(err?.message || "Failed updating upload limits", "error");
    } finally {
      setSaving(false);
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
            <span>Global Upload Limits</span>
          </h2>
          <button
            type="button"
            onClick={closeModal}
            class="text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        <div class="space-y-2">
          <span class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Quick Upload Speed Presets
          </span>
          <div class="grid grid-cols-5 gap-1.5">
            <For each={UPLOAD_SPEED_PRESETS}>
              {(preset) => (
                <button
                  type="button"
                  onClick={() => setUlLimitKB(preset.ul)}
                  class={`py-1.5 px-1.5 rounded-lg border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                    ulLimitKB() === preset.ul
                      ? "bg-indigo-600/20 border-indigo-500/60 text-indigo-300"
                      : "bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300"
                  }`}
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
              Max Upload Speed (KB/s, 0 = Unlimited)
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
                Max Active Uploads Queue Ceiling
              </label>
              <div class="flex items-center gap-1">
                <For each={MAX_ACTIVE_PRESETS}>
                  {(pv) => (
                    <button
                      type="button"
                      onClick={() => setMaxActiveUL(pv)}
                      class={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                        maxActiveUL() === pv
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
              disabled={loadingLimits()}
              value={maxActiveUL()}
              onInput={(e) =>
                setMaxActiveUL(Math.max(1, Math.min(50, Number(e.currentTarget.value) || 5)))
              }
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500 disabled:opacity-50"
            />
          </div>
        </div>

        <div class="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={closeModal}
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loadingLimits() || saving()}
            onClick={() => void handleSaveLimits()}
            class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 transition-all disabled:opacity-50 cursor-pointer"
          >
            {saving() ? "Saving..." : "Apply Limits"}
          </button>
        </div>
      </div>
    </div>
  );
}
