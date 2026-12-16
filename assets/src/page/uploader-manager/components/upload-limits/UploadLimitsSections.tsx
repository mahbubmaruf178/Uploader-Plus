import { For, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { UploadLimitsController } from "./useUploadLimits";

const UPLOAD_SPEED_PRESETS = [
  { label: "Unlimited", ul: 0 },
  { label: "512 KB/s", ul: 512 },
  { label: "2 MB/s", ul: 2048 },
  { label: "5 MB/s", ul: 5120 },
  { label: "10 MB/s", ul: 10240 },
] as const;

const MAX_ACTIVE_PRESETS = [1, 3, 5, 10] as const;

export function UploadLimitsHeader(props: { onClose: () => void }): JSX.Element {
  return (
    <div class="flex items-center justify-between pb-2 border-b border-slate-800">
      <h2 class="text-sm font-bold text-white flex items-center gap-2">
        <span class="text-indigo-400 flex items-center">{Icons.settings("w-4 h-4")}</span>
        <span>Global Upload Limits</span>
      </h2>
      <button
        type="button"
        onClick={() => props.onClose()}
        class="text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
      >
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}

export function SpeedPresetsGrid(props: { ctrl: UploadLimitsController }): JSX.Element {
  return (
    <div class="space-y-2">
      <span class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
        Quick Upload Speed Presets
      </span>
      <div class="grid grid-cols-5 gap-1.5">
        <For each={UPLOAD_SPEED_PRESETS}>
          {(preset) => (
            <button
              type="button"
              onClick={() => props.ctrl.setUlLimitKB(preset.ul)}
              class={`py-1.5 px-1.5 rounded-lg border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                props.ctrl.ulLimitKB() === preset.ul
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
  );
}

export function MaxSpeedField(props: { ctrl: UploadLimitsController }): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Max Upload Speed (KB/s, 0 = Unlimited)
      </label>
      <input
        type="number"
        min="0"
        disabled={props.ctrl.loadingLimits()}
        value={props.ctrl.ulLimitKB()}
        onInput={(e) => props.ctrl.setUlLimitKB(Math.max(0, Number(e.currentTarget.value) || 0))}
        class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500 disabled:opacity-50"
      />
    </div>
  );
}

function MaxActivePresets(props: { ctrl: UploadLimitsController }): JSX.Element {
  return (
    <div class="flex items-center gap-1">
      <For each={MAX_ACTIVE_PRESETS}>
        {(pv) => (
          <button
            type="button"
            onClick={() => props.ctrl.setMaxActiveUL(pv)}
            class={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
              props.ctrl.maxActiveUL() === pv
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
  );
}

export function MaxActiveField(props: { ctrl: UploadLimitsController }): JSX.Element {
  return (
    <div>
      <div class="flex items-center justify-between mb-1">
        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          Max Active Uploads Queue Ceiling
        </label>
        <MaxActivePresets ctrl={props.ctrl} />
      </div>
      <input
        type="number"
        min="1"
        max="50"
        disabled={props.ctrl.loadingLimits()}
        value={props.ctrl.maxActiveUL()}
        onInput={(e) =>
          props.ctrl.setMaxActiveUL(Math.max(1, Math.min(50, Number(e.currentTarget.value) || 5)))
        }
        class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500 disabled:opacity-50"
      />
    </div>
  );
}

export function UploadLimitsFooter(props: { ctrl: UploadLimitsController }): JSX.Element {
  return (
    <div class="pt-2 flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => props.ctrl.closeModal()}
        class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={props.ctrl.loadingLimits() || props.ctrl.saving()}
        onClick={() => void props.ctrl.handleSaveLimits()}
        class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 transition-all disabled:opacity-50 cursor-pointer"
      >
        {props.ctrl.saving() ? "Saving..." : "Apply Limits"}
      </button>
    </div>
  );
}
