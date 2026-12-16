import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { NotificationItem } from "@/types/app";
import { cleanCaller, formatLogDate, formatLogTime, getLevelMeta } from "../../helpers";
import { selectedLogSignal } from "../../signals";

function RawLogMetaRow(props: { log: NotificationItem; badge: string; label: string }): JSX.Element {
  const callerStr = () => cleanCaller(props.log.caller);
  const dateStr = () => formatLogDate(props.log.timestamp);

  return (
    <div class="flex flex-wrap items-center gap-2 mb-1.5">
      <span class={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${props.badge}`}>
        {props.label}
      </span>
      <Show when={callerStr()}>
        <span class="text-[11px] font-mono text-indigo-400 truncate max-w-xs" title={props.log.caller}>
          {callerStr()}
        </span>
      </Show>
      <span class="text-[10px] font-mono text-slate-500 ml-auto sm:ml-0">
        {formatLogTime(props.log.timestamp)} {dateStr() ? `· ${dateStr()}` : ""}
      </span>
    </div>
  );
}

function RawLogDetailsButton(props: { log: NotificationItem }): JSX.Element {
  return (
    <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); selectedLogSignal.value = props.log; }}
        class="px-2.5 py-1.5 rounded-xl bg-slate-900 group-hover:bg-indigo-600/20 border border-slate-800 group-hover:border-indigo-500/30 text-slate-400 group-hover:text-indigo-300 text-xs font-semibold transition-all inline-flex items-center gap-1 cursor-pointer"
      >
        <span>Details</span>
        {Icons.chevronRight("w-3 h-3")}
      </button>
    </div>
  );
}

export function RawLogCard(props: { log: NotificationItem }): JSX.Element {
  const meta = () => getLevelMeta(props.log.level);
  return (
    <div
      onClick={() => { selectedLogSignal.value = props.log; }}
      class="group bg-[#0D1424] hover:bg-[#11192e] border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-3.5 sm:p-4 transition-all shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
    >
      <div class="flex items-start gap-3 min-w-0 flex-1">
        <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-base bg-slate-900 border border-slate-800 shadow-sm mt-0.5 text-slate-300">
          {meta().icon("w-4 h-4")}
        </div>
        <div class="min-w-0 flex-1">
          <RawLogMetaRow log={props.log} badge={meta().badge} label={meta().label} />
          <p class="text-xs font-mono text-slate-300 font-medium leading-relaxed break-words line-clamp-2">
            {props.log.message}
          </p>
        </div>
      </div>
      <RawLogDetailsButton log={props.log} />
    </div>
  );
}
