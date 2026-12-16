import { For, type JSX } from "solid-js";
import type { AppSettings } from "@/types/app";
import { updateDraftField } from "../../signals";
import { SettingMeta } from "../../helpers";

const MIN_SPLIT_OPTIONS = [1, 2, 3, 4, 5, 8, 10];
const BUFFER_OPTIONS = [16, 32, 64, 128, 256, 512];

function SplittingToggleRow(props: { checked: boolean }): JSX.Element {
  return (
    <div class="flex items-center justify-between">
      <div class="space-y-1">
        <div class="flex items-center gap-2">
          <label class="font-bold text-slate-200">Dynamic Work-Stealing Algorithm (&quot;Help Split&quot;)</label>
          <span class="px-2 py-0.2 rounded text-[9px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            Gopeed Engine Spec
          </span>
        </div>
        <p class="text-[11px] text-slate-400 max-w-xl">
          Work-stealing chunk algorithm; fast workers dynamically steal and split slow chunks in half.
        </p>
      </div>
      <label class="relative inline-flex items-center cursor-pointer shrink-0">
        <input
          type="checkbox"
          checked={props.checked}
          onChange={(e) => updateDraftField("EnableDynamicSplitting", e.currentTarget.checked)}
          class="sr-only peer"
        />
        <div class="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
      </label>
    </div>
  );
}

function SelectOptionHeader(props: { title: string; value: number; unit: string; description: string }): JSX.Element {
  return (
    <>
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-semibold text-slate-300">{props.title}</span>
        <span class="text-xs font-mono font-bold text-indigo-400">{props.value} {props.unit}</span>
      </div>
      <p class="text-[10px] text-slate-400">{props.description}</p>
    </>
  );
}

function SelectOptionBlock(props: {
  field: string; title: string; unit: string; description: string;
  options: number[]; def: number; range: string; defSuffix: string;
  optionSuffix?: string; note?: string; value: number;
}): JSX.Element {
  return (
    <div class="space-y-1.5">
      <SelectOptionHeader title={props.title} value={props.value} unit={props.unit} description={props.description} />
      <select
        value={props.value}
        onChange={(e) => updateDraftField(props.field, Number(e.currentTarget.value))}
        class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs font-semibold focus:border-indigo-500 outline-none cursor-pointer"
      >
        <For each={props.options}>
          {(val) => (
            <option value={val} selected={props.value === val}>
              {val} {props.unit}{props.optionSuffix || ""}{val === props.def ? props.defSuffix : ""}
            </option>
          )}
        </For>
      </select>
      <SettingMeta tomlKey={props.field} def={String(props.def)} range={props.range} note={props.note} />
    </div>
  );
}

function SplittingSelectGrid(props: { draft: AppSettings }): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800/60">
      <SelectOptionBlock
        field="MinSplitSizeMB"
        title="Min Split Chunk Size"
        unit="MB"
        description="Minimum remaining chunk size in Megabytes required before it can be split."
        options={MIN_SPLIT_OPTIONS}
        def={1}
        range="Min: 1 | Max: 10 MB"
        defSuffix=" (Default - Fast files)"
        value={props.draft.MinSplitSizeMB || 1}
      />
      <SelectOptionBlock
        field="ChunkBufferSizeKB"
        title="Worker Read Buffer Size"
        unit="KB"
        description="In-memory stream read buffer size in Kilobytes per worker (pooled via sync.Pool)."
        options={BUFFER_OPTIONS}
        def={64}
        range="Min: 16 | Max: 512 KB"
        defSuffix=" (Default - Pooled sync.Pool)"
        optionSuffix=" Buffer"
        note="Pooled via sync.Pool"
        value={props.draft.ChunkBufferSizeKB || 64}
      />
    </div>
  );
}

export function DynamicSplittingCard(props: { draft: AppSettings }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 md:col-span-2">
      <SplittingToggleRow checked={props.draft.EnableDynamicSplitting !== false} />
      <SettingMeta tomlKey="EnableDynamicSplitting" def="true" range="true | false" note="Dynamic work-stealing algorithm" />
      <SplittingSelectGrid draft={props.draft} />
    </div>
  );
}
