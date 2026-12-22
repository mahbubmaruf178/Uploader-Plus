import { For, createSelector, type JSX } from "solid-js";
import { SettingMeta } from "../../helpers";

type DuplicateMode = "ask" | "skip" | "upload";

interface ModeOption {
  id: DuplicateMode;
  label: string;
  badge: string;
  description: string;
}

const MODE_OPTIONS: ModeOption[] = [
  { id: "ask", label: "Ask Every Time", badge: "Ask", description: "Show Skip / Upload Anyway confirmation popup." },
  { id: "skip", label: "Always Skip", badge: "Skip", description: "Silently skip duplicate uploads without prompting." },
  { id: "upload", label: "Always Upload", badge: "Upload", description: "Upload duplicates automatically without asking." },
];

function ModeOptionButton(props: {
  option: ModeOption;
  selected: boolean;
  onSelect: (id: DuplicateMode) => void;
}): JSX.Element {
  const activeCls = () =>
    props.selected
      ? "bg-indigo-500/15 border-indigo-500/60 text-indigo-200 ring-1 ring-indigo-500/30"
      : "bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-900";
  return (
    <button
      type="button"
      onClick={() => props.onSelect(props.option.id)}
      class={`text-left p-3 rounded-xl border transition-all cursor-pointer ${activeCls()}`}
    >
      <div class="font-bold text-xs">{props.option.label}</div>
      <div class="text-[11px] text-slate-400 mt-1 leading-snug">{props.option.description}</div>
    </button>
  );
}

export function DuplicateUploadCard(props: {
  value: DuplicateMode;
  onChange: (mode: DuplicateMode) => void;
}): JSX.Element {
  const isSelected = createSelector(() => props.value);
  const badge = () => MODE_OPTIONS.find((o) => o.id === props.value)?.badge || "Ask";
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
      <div class="flex items-start justify-between gap-2">
        <div>
          <span class="font-bold text-slate-200 block">Duplicate Upload Confirmation</span>
          <p class="text-[11px] text-slate-400 mt-1 leading-relaxed">
            Control what happens when AutoMotion or a manual upload detects a file already queued, uploading, or uploaded to the same host.
          </p>
        </div>
        <span class="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">
          {badge()}
        </span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <For each={MODE_OPTIONS}>
          {(opt) => <ModeOptionButton option={opt} selected={isSelected(opt.id)} onSelect={props.onChange} />}
        </For>
      </div>
      <SettingMeta tomlKey="DuplicateUploadAction" def="ask" range="ask | skip | upload" note="AutoMotion & Manual" />
    </div>
  );
}
