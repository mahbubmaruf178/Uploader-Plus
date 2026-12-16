import { For, Show, type JSX } from "solid-js";
import { updateDraftField } from "../../signals";
import { SettingMeta } from "../../helpers";

export interface RangePresetCardProps {
  field: string;
  title: string;
  subtitle: string;
  unit: string;
  min: number;
  max: number;
  step?: number;
  def: number;
  presets: number[];
  description: string;
  note: string;
  value: number;
}

function RangeHeader(props: {
  title: string;
  subtitle: string;
  value: number;
  unit: string;
}): JSX.Element {
  return (
    <div class="flex items-center justify-between">
      <div>
        <label class="font-bold text-slate-200 block">{props.title}</label>
        <span class="text-[11px] text-slate-400">{props.subtitle}</span>
      </div>
      <span class="text-sm font-mono font-bold text-indigo-400 px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800">
        {props.value} {props.unit}
      </span>
    </div>
  );
}

function RangePresets(props: {
  field: string;
  presets: number[];
  def: number;
  value: number;
}): JSX.Element {
  return (
    <div class="flex items-center gap-1.5 pt-1">
      <span class="text-[10px] text-slate-500 font-semibold mr-1">Presets:</span>
      <For each={props.presets}>
        {(val) => (
          <button
            type="button"
            onClick={() => updateDraftField(props.field, val)}
            class={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
              props.value === val
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
            }`}
          >
            {val}
            {val === props.def ? " (Def)" : ""}
          </button>
        )}
      </For>
    </div>
  );
}

export function RangePresetCard(props: RangePresetCardProps): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
      <RangeHeader title={props.title} subtitle={props.subtitle} value={props.value} unit={props.unit} />
      <div class="flex items-center gap-3">
        <span class="text-[10px] text-slate-500 font-mono">{props.min}</span>
        <input
          type="range"
          min={props.min}
          max={props.max}
          step={props.step ?? 1}
          value={props.value}
          onInput={(e) => updateDraftField(props.field, Number(e.currentTarget.value))}
          class="w-full accent-indigo-500 cursor-pointer"
        />
        <span class="text-[10px] text-slate-500 font-mono">{props.max}</span>
      </div>
      <RangePresets field={props.field} presets={props.presets} def={props.def} value={props.value} />
      <Show when={props.description}>
        <p class="text-[11px] text-slate-400 leading-relaxed">{props.description}</p>
      </Show>
      <SettingMeta tomlKey={props.field} def={String(props.def)} range={`Min: ${props.min} | Max: ${props.max}`} note={props.note} />
    </div>
  );
}
