import { For, type JSX } from "solid-js";
import { updateDraftField } from "../../signals";
import { SPEED_PRESETS, SettingMeta, formatSpeed } from "../../helpers";

export interface SpeedLimitCardProps {
  field: "GlobalDownloadLimit" | "GlobalUploadLimit";
  title: string;
  subtitle: string;
  note: string;
  currentSpeed: number;
}

function SpeedLimitHeader(props: {
  title: string;
  subtitle: string;
  currentSpeed: number;
}): JSX.Element {
  return (
    <div class="flex items-center justify-between">
      <div>
        <label class="font-bold text-slate-200 block">{props.title}</label>
        <span class="text-[11px] text-slate-400">{props.subtitle}</span>
      </div>
      <span
        class={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg border ${
          props.currentSpeed === 0
            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
            : "bg-amber-500/10 text-amber-400 border-amber-500/20"
        }`}
      >
        {formatSpeed(props.currentSpeed)}
      </span>
    </div>
  );
}

function SpeedPresetButtons(props: { field: string; currentSpeed: number }): JSX.Element {
  return (
    <div class="flex flex-wrap gap-1.5 pt-1">
      <For each={SPEED_PRESETS}>
        {(preset) => (
          <button
            type="button"
            onClick={() => updateDraftField(props.field, preset.value)}
            class={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
              props.currentSpeed === preset.value
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
            }`}
          >
            {preset.label}
          </button>
        )}
      </For>
    </div>
  );
}

export function SpeedLimitCard(props: SpeedLimitCardProps): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
      <SpeedLimitHeader
        title={props.title}
        subtitle={props.subtitle}
        currentSpeed={props.currentSpeed}
      />
      <SpeedPresetButtons field={props.field} currentSpeed={props.currentSpeed} />
      <SettingMeta
        tomlKey={props.field}
        def="0 (unlimited)"
        range="0 (unlimited) | Bytes/sec"
        note={props.note}
      />
    </div>
  );
}
