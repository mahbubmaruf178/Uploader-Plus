import { For, type JSX } from "solid-js";
import { updateDraftField } from "../../signals";
import { SettingMeta } from "../../helpers";

const CONCURRENCY_PRESETS = [1, 3, 5, 8, 10, 15];

export interface ConcurrencyLimitCardProps {
  field: "MaxActiveDownloads" | "MaxActiveUploads";
  title: string;
  subtitle: string;
  description: string;
  max: number;
  note: string;
  value: number | string | undefined;
}

function handleNumericInput(field: string, raw: string): void {
  if (raw === "") {
    updateDraftField(field, "");
    return;
  }
  const parsed = Number(raw);
  if (!Number.isNaN(parsed)) updateDraftField(field, parsed);
}

function handleNumericBlur(field: string, raw: string, max: number): void {
  const parsed = Number(raw);
  const clamped = Number.isFinite(parsed) && parsed > 0 ? Math.max(1, Math.min(max, Math.round(parsed))) : 5;
  updateDraftField(field, clamped);
}

function ConcurrencyHeader(props: {
  field: string;
  title: string;
  subtitle: string;
  max: number;
  value: number | string | undefined;
}): JSX.Element {
  return (
    <div class="flex items-center justify-between">
      <div>
        <label class="font-bold text-slate-200 block">{props.title}</label>
        <span class="text-[11px] text-slate-400">{props.subtitle}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <input
          type="number"
          min={1}
          max={props.max}
          value={props.value ?? ""}
          onInput={(e) => handleNumericInput(props.field, e.currentTarget.value)}
          onBlur={(e) => handleNumericBlur(props.field, e.currentTarget.value, props.max)}
          class="w-14 text-center text-sm font-mono font-bold text-indigo-400 px-1.5 py-0.5 rounded-lg bg-slate-950 border border-slate-800 outline-none focus:border-indigo-500"
        />
        <span class="text-xs text-slate-400 font-medium">tasks</span>
      </div>
    </div>
  );
}

function ConcurrencyRangeSlider(props: {
  field: string;
  max: number;
  value: number | string | undefined;
}): JSX.Element {
  return (
    <div class="flex items-center gap-3">
      <span class="text-[10px] text-slate-500 font-mono">1</span>
      <input
        type="range"
        min={1}
        max={props.max}
        value={Number(props.value) || 5}
        onInput={(e) => updateDraftField(props.field, Number(e.currentTarget.value))}
        class="w-full accent-indigo-500 cursor-pointer"
      />
      <span class="text-[10px] text-slate-500 font-mono">{props.max}</span>
    </div>
  );
}

function ConcurrencyPresets(props: {
  field: string;
  value: number | string | undefined;
}): JSX.Element {
  return (
    <div class="flex items-center gap-1.5 pt-1">
      <span class="text-[10px] text-slate-500 font-semibold mr-1">Presets:</span>
      <For each={CONCURRENCY_PRESETS}>
        {(presetVal) => (
          <button
            type="button"
            onClick={() => updateDraftField(props.field, presetVal)}
            class={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
              (props.value ?? 5) === presetVal
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
            }`}
          >
            {presetVal}
            {presetVal === 5 ? " (Def)" : ""}
          </button>
        )}
      </For>
    </div>
  );
}

export function ConcurrencyLimitCard(props: ConcurrencyLimitCardProps): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
      <ConcurrencyHeader
        field={props.field}
        title={props.title}
        subtitle={props.subtitle}
        max={props.max}
        value={props.value}
      />
      <ConcurrencyRangeSlider field={props.field} max={props.max} value={props.value} />
      <ConcurrencyPresets field={props.field} value={props.value} />
      <p class="text-[11px] text-slate-400 leading-relaxed">{props.description}</p>
      <SettingMeta tomlKey={props.field} def="5" range={`Min: 1 | Max: ${props.max}`} note={props.note} />
    </div>
  );
}
