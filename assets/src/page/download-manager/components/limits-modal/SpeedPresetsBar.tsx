import { For, type JSX } from "solid-js";
import { SPEED_PRESETS } from "./constants";

export function SpeedPresetsBar(props: { onApply: (dl: number, ul: number) => void }): JSX.Element {
  return (
    <div class="space-y-2">
      <span class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Quick Speed Presets</span>
      <div class="grid grid-cols-4 gap-2">
        <For each={SPEED_PRESETS}>
          {(preset) => (
            <button
              type="button"
              onClick={() => props.onApply(preset.dl, preset.ul)}
              class="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-mono font-bold text-indigo-300 transition-colors"
            >
              {preset.label}
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
