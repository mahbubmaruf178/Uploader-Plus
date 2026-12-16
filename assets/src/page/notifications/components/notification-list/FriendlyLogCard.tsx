import { For, Show, type JSX } from "solid-js";
import type { NotificationItem } from "@/types/app";
import { parseFriendlyNotification, type FriendlyNotification } from "../../helpers";
import { selectedLogSignal } from "../../signals";
import { FriendlyActionLink } from "./FriendlyActionLink";

function FriendlyCardMeta(props: { item: FriendlyNotification; timestamp: NotificationItem["timestamp"] }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-2">
      <span class={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${props.item.badgeClass}`}>
        {props.item.badgeLabel}
      </span>
      <For each={props.item.tags || []}>
        {(tag) => <span class={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${tag.class}`}>{tag.label}</span>}
      </For>
      <span class="text-[11px] text-slate-500 font-medium ml-auto" title={String(props.timestamp ?? "")}>
        {props.item.relativeTime}
      </span>
    </div>
  );
}

function FriendlyCardBody(props: { item: FriendlyNotification; timestamp: NotificationItem["timestamp"] }): JSX.Element {
  return (
    <div class="flex items-start gap-3.5 min-w-0 flex-1">
      <div class={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm border transition-transform group-hover:scale-105 ${props.item.iconBg}`}>
        {props.item.icon("w-5 h-5")}
      </div>
      <div class="min-w-0 flex-1 space-y-1">
        <FriendlyCardMeta item={props.item} timestamp={props.timestamp} />
        <h4 class="text-xs sm:text-sm font-bold text-white tracking-tight truncate" title={props.item.title}>
          {props.item.title}
        </h4>
        <p class="text-xs text-slate-300 font-normal leading-relaxed break-words line-clamp-2">
          {props.item.description}
        </p>
      </div>
    </div>
  );
}

export function FriendlyLogCard(props: { log: NotificationItem }): JSX.Element {
  return (
    <Show when={parseFriendlyNotification(props.log)}>
      {(friendly) => (
        <div
          onClick={() => { selectedLogSignal.value = props.log; }}
          class="group bg-[#0D1424] hover:bg-[#11192e] border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-3.5 sm:p-4.5 transition-all shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 cursor-pointer"
        >
          <FriendlyCardBody item={friendly()} timestamp={props.log.timestamp} />
          <div class="flex items-center gap-2 shrink-0 self-end md:self-center pt-1 md:pt-0">
            <FriendlyActionLink action={friendly().action} />
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); selectedLogSignal.value = props.log; }}
              class="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white text-xs font-semibold transition-all cursor-pointer"
              title="View full event details"
            >
              Details
            </button>
          </div>
        </div>
      )}
    </Show>
  );
}
