import { For, Show, type JSX } from "solid-js";
import { ACTION_OPTIONS, DAY_LABELS, type ScheduleRule } from "./types";

interface RuleCardProps {
  rule: ScheduleRule;
  idx: number;
  onUpdate: (idx: number, patch: Partial<ScheduleRule>) => void;
  onToggleDay: (idx: number, day: number) => void;
  onRemove: (idx: number) => void;
}

function RuleCardHeader(props: RuleCardProps): JSX.Element {
  return (
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2.5 flex-1 min-w-[200px]">
        <input
          type="checkbox"
          checked={props.rule.enabled}
          onChange={(e) => props.onUpdate(props.idx, { enabled: e.currentTarget.checked })}
          class="accent-indigo-500 w-3.5 h-3.5 cursor-pointer"
        />
        <input
          type="text"
          value={props.rule.name}
          onInput={(e) => props.onUpdate(props.idx, { name: e.currentTarget.value })}
          placeholder="Rule Name"
          class="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-indigo-500"
        />
      </div>
      <button
        type="button"
        onClick={() => props.onRemove(props.idx)}
        class="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 text-[11px] font-bold cursor-pointer"
      >
        Remove
      </button>
    </div>
  );
}

function RuleTimeInput(props: {
  label: string;
  value: string;
  onInput: (val: string) => void;
}): JSX.Element {
  return (
    <div>
      <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
        {props.label}
      </label>
      <input
        type="time"
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
      />
    </div>
  );
}

function RuleActionSelect(props: {
  action: ScheduleRule["action"];
  onChange: (action: ScheduleRule["action"]) => void;
}): JSX.Element {
  return (
    <div>
      <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
        Action
      </label>
      <select
        value={props.action}
        onChange={(e) => props.onChange(e.currentTarget.value as ScheduleRule["action"])}
        class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
      >
        <For each={ACTION_OPTIONS}>
          {(opt) => <option value={opt.value}>{opt.label}</option>}
        </For>
      </select>
    </div>
  );
}

function RuleMaxActiveInput(props: {
  value: number;
  onInput: (val: number) => void;
}): JSX.Element {
  return (
    <div>
      <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
        Max Active DL (0 = Default)
      </label>
      <input
        type="number"
        min={0}
        max={50}
        value={props.value}
        onInput={(e) => props.onInput(Math.max(0, Number(e.currentTarget.value) || 0))}
        class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
      />
    </div>
  );
}

function RuleScheduleGrid(props: RuleCardProps): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <RuleTimeInput
        label="Start Time"
        value={props.rule.start_time}
        onInput={(v) => props.onUpdate(props.idx, { start_time: v })}
      />
      <RuleTimeInput
        label="End Time"
        value={props.rule.end_time}
        onInput={(v) => props.onUpdate(props.idx, { end_time: v })}
      />
      <RuleActionSelect
        action={props.rule.action}
        onChange={(a) => props.onUpdate(props.idx, { action: a })}
      />
      <RuleMaxActiveInput
        value={props.rule.max_active_downloads}
        onInput={(v) => props.onUpdate(props.idx, { max_active_downloads: v })}
      />
    </div>
  );
}

function RuleThrottleInput(props: {
  label: string;
  value: number;
  onInput: (val: number) => void;
}): JSX.Element {
  return (
    <div>
      <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
        {props.label}
      </label>
      <input
        type="number"
        min={0}
        value={props.value}
        onInput={(e) => props.onInput(Math.max(0, Number(e.currentTarget.value) || 0))}
        class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-xs text-amber-300 outline-none focus:border-indigo-500"
      />
    </div>
  );
}

function RuleThrottleFields(props: RuleCardProps): JSX.Element {
  return (
    <Show when={props.rule.action === "throttle"}>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <RuleThrottleInput
          label="Download Limit (KB/s, 0 = Unlimited)"
          value={props.rule.download_limit_kbps}
          onInput={(v) => props.onUpdate(props.idx, { download_limit_kbps: v })}
        />
        <RuleThrottleInput
          label="Upload Limit (KB/s, 0 = Unlimited)"
          value={props.rule.upload_limit_kbps}
          onInput={(v) => props.onUpdate(props.idx, { upload_limit_kbps: v })}
        />
      </div>
    </Show>
  );
}

function RuleDayButton(props: {
  label: string;
  active: boolean;
  onClick: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => props.onClick()}
      class={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
        props.active
          ? "bg-indigo-600 text-white"
          : "bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200"
      }`}
    >
      {props.label}
    </button>
  );
}

function RuleDaysSelector(props: RuleCardProps): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-1.5 pt-1">
      <span class="text-[10px] text-slate-500 font-semibold mr-1">Days:</span>
      <For each={DAY_LABELS}>
        {(d) => (
          <RuleDayButton
            label={d.label}
            active={(props.rule.days || []).includes(d.id)}
            onClick={() => props.onToggleDay(props.idx, d.id)}
          />
        )}
      </For>
      <Show when={!props.rule.days || props.rule.days.length === 0}>
        <span class="text-[10px] text-emerald-400/90 ml-1 font-medium">Every Day</span>
      </Show>
    </div>
  );
}

function RuleCardBody(props: RuleCardProps): JSX.Element {
  return (
    <>
      <RuleScheduleGrid
        rule={props.rule}
        idx={props.idx}
        onUpdate={props.onUpdate}
        onToggleDay={props.onToggleDay}
        onRemove={props.onRemove}
      />
      <RuleThrottleFields
        rule={props.rule}
        idx={props.idx}
        onUpdate={props.onUpdate}
        onToggleDay={props.onToggleDay}
        onRemove={props.onRemove}
      />
    </>
  );
}

export function ScheduleRuleCard(props: RuleCardProps): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 text-xs">
      <RuleCardHeader
        rule={props.rule}
        idx={props.idx}
        onUpdate={props.onUpdate}
        onToggleDay={props.onToggleDay}
        onRemove={props.onRemove}
      />
      <RuleCardBody
        rule={props.rule}
        idx={props.idx}
        onUpdate={props.onUpdate}
        onToggleDay={props.onToggleDay}
        onRemove={props.onRemove}
      />
      <RuleDaysSelector
        rule={props.rule}
        idx={props.idx}
        onUpdate={props.onUpdate}
        onToggleDay={props.onToggleDay}
        onRemove={props.onRemove}
      />
    </div>
  );
}
