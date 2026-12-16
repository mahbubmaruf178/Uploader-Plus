import { For, type JSX } from "solid-js";
import { MAX_ACTIVE_PRESETS, clampMaxActive } from "./constants";

function MaxActivePresets(props: { value: number; onSelect: (v: number) => void }): JSX.Element {
  return (
    <div class="flex items-center gap-1">
      <For each={MAX_ACTIVE_PRESETS}>
        {(pv) => (
          <button
            type="button"
            onClick={() => props.onSelect(pv)}
            class={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors ${
              props.value === pv ? "bg-indigo-600 text-white" : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
            }`}
          >
            {pv}{pv === 5 ? " (Def)" : ""}
          </button>
        )}
      </For>
    </div>
  );
}

export function MaxActiveField(props: { value: number; onChange: (v: number) => void }): JSX.Element {
  return (
    <div>
      <div class="flex items-center justify-between mb-1">
        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Max Active Downloads Queue Ceiling</label>
        <MaxActivePresets value={props.value} onSelect={props.onChange} />
      </div>
      <input
        type="number"
        min="1"
        max="50"
        value={props.value}
        onInput={(e) => props.onChange(clampMaxActive(Number(e.currentTarget.value)))}
        class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500"
      />
      <p class="text-[10px] text-slate-500 mt-1">
        Controls how many downloads run simultaneously (default: 5). Extra downloads remain in QUEUED state.
      </p>
    </div>
  );
}
