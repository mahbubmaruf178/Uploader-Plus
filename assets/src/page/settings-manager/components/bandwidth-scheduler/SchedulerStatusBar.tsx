import { Show, type JSX } from "solid-js";
import { formatSpeed } from "../../helpers";
import type { ScheduleStatus, SchedulerFeedback } from "./types";

function StatusContent(props: { ev: ScheduleStatus }): JSX.Element {
  const isActive = () => props.ev.enabled && Boolean(props.ev.active_rule_id);
  const label = () =>
    props.ev.enabled && props.ev.active_rule_name
      ? `${props.ev.active_rule_name} (${props.ev.applied_action})`
      : "Default Settings";

  return (
    <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800/80 text-xs">
      <div class="flex items-center gap-2">
        <span class={`w-2 h-2 rounded-full ${isActive() ? "bg-emerald-400 animate-pulse" : "bg-slate-500"}`} />
        <span class="text-slate-400 font-medium">Active Window:</span>
        <span class="font-bold text-white">{label()}</span>
      </div>
      <div class="flex items-center gap-3 text-[11px] font-mono text-slate-300">
        <span>DL: {formatSpeed(props.ev.applied_dl_bytes_per_sec || 0)}</span>
        <span>UL: {formatSpeed(props.ev.applied_ul_bytes_per_sec || 0)}</span>
        <span>Max Active: {props.ev.applied_max_active_dl || "Default"}</span>
      </div>
    </div>
  );
}

export function SchedulerStatusBar(props: { evaluation: ScheduleStatus | null }): JSX.Element {
  return (
    <Show when={props.evaluation}>
      {(ev) => <StatusContent ev={ev()} />}
    </Show>
  );
}

export function SchedulerFeedbackBanner(props: { feedback: SchedulerFeedback | null }): JSX.Element {
  return (
    <Show when={props.feedback}>
      {(fb) => (
        <div
          class={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
            fb().type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          {fb().text}
        </div>
      )}
    </Show>
  );
}
