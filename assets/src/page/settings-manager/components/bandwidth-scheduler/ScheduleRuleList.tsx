import { For, Show, type JSX } from "solid-js";
import { ScheduleRuleCard } from "./ScheduleRuleCard";
import type { BandwidthSchedulerController } from "./useBandwidthScheduler";

function EmptyScheduleNotice(): JSX.Element {
  return (
    <div class="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
      No schedule windows configured yet. Click{" "}
      <span class="text-slate-200 font-semibold">+ Add Time Window</span> or load the overnight
      preset.
    </div>
  );
}

export function ScheduleRuleList(props: { ctrl: BandwidthSchedulerController }): JSX.Element {
  return (
    <Show
      when={!props.ctrl.loading()}
      fallback={<div class="text-xs text-slate-400 py-4 text-center">Loading schedule...</div>}
    >
      <Show when={props.ctrl.config().rules.length > 0} fallback={<EmptyScheduleNotice />}>
        <div class="space-y-3">
          <For each={props.ctrl.config().rules}>
            {(rule, idx) => (
              <ScheduleRuleCard
                rule={rule}
                idx={idx()}
                onUpdate={props.ctrl.updateRule}
                onToggleDay={props.ctrl.toggleRuleDay}
                onRemove={props.ctrl.removeRule}
              />
            )}
          </For>
        </div>
      </Show>
    </Show>
  );
}
