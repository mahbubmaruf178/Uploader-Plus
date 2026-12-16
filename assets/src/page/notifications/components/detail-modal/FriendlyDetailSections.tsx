import { Show, createSignal, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import type { NotificationItem } from "@/types/app";
import { cleanCaller, type FriendlyNotification } from "../../helpers";
import { CopyActionButton } from "./CopyActionButton";
import { copyNotificationLog, formatPrettyMessage } from "./detailHelpers";

export function FriendlyDetailHeader(props: { friendly: FriendlyNotification; onClose: () => void }): JSX.Element {
  return (
    <div class="flex items-start justify-between pb-4 border-b border-slate-800/80 shrink-0">
      <div class="flex items-center gap-3.5">
        <div class={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md border ${props.friendly.iconBg}`}>
          {props.friendly.icon("w-6 h-6")}
        </div>
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider ${props.friendly.badgeClass}`}>
              {props.friendly.badgeLabel}
            </span>
            <span class="text-xs text-slate-400 font-medium">{props.friendly.relativeTime}</span>
          </div>
          <h3 class="text-base sm:text-lg font-bold text-white tracking-tight leading-snug break-words">{props.friendly.title}</h3>
        </div>
      </div>
      <button type="button" onClick={props.onClose} class="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer" title="Close">
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}

function DiagnosticsBody(props: { log: NotificationItem }): JSX.Element {
  const [copiedLog, setCopiedLog] = createSignal(false);
  return (
    <div class="mt-2.5 p-3.5 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5 text-xs font-mono animate-fadeIn">
      <div class="flex items-center justify-between text-[11px] text-slate-400">
        <span>
          <Show when={props.log.type} fallback={<>Caller: <span class="text-indigo-300">{cleanCaller(props.log.caller) || "—"}</span></>}>
            Event: <span class="text-indigo-300">{props.log.type}</span>
            <Show when={props.log.task_id}> · Task: <span class="text-slate-300">{props.log.task_id}</span></Show>
          </Show>
        </span>
        <CopyActionButton
          copied={copiedLog()}
          label="Copy Raw"
          copiedLabel="Copied"
          onClick={() => copyNotificationLog(props.log, setCopiedLog)}
        />
      </div>
      <pre class="text-[11px] text-slate-300 whitespace-pre-wrap break-all leading-relaxed bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80 max-h-40 overflow-y-auto select-text">
        {formatPrettyMessage(props.log.message)}
      </pre>
    </div>
  );
}

export function DeveloperDiagnostics(props: { log: NotificationItem }): JSX.Element {
  const [open, setOpen] = createSignal(false);
  return (
    <div class="pt-2 border-t border-slate-800/60">
      <button
        type="button"
        onClick={() => setOpen(!open())}
        class="w-full text-left flex items-center justify-between py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
      >
        <span class="flex items-center gap-1.5">{Icons.wrench("w-3.5 h-3.5")}<span>Developer Diagnostics</span></span>
        <span class="text-xs text-slate-500 font-mono inline-flex items-center gap-1">
          <span>{open() ? "Hide" : "Show"}</span>
          {open() ? Icons.chevronUp("w-3 h-3") : Icons.chevronDown("w-3 h-3")}
        </span>
      </button>
      <Show when={open()}><DiagnosticsBody log={props.log} /></Show>
    </div>
  );
}

export function FriendlyDetailFooter(props: { action?: FriendlyNotification["action"]; onClose: () => void }): JSX.Element {
  return (
    <div class="flex items-center justify-between pt-3 border-t border-slate-800/80 shrink-0">
      <div>
        <Show when={props.action}>
          {(act) => (
            <Show
              when={act().url}
              fallback={
                <A href={act().href || "/"} onClick={props.onClose} class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer">
                  <span>{act().label}</span>{Icons.chevronRight("w-3.5 h-3.5")}
                </A>
              }
            >
              <a href={act().url} target="_blank" rel="noopener noreferrer" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer">
                <span>{act().label}</span>{Icons.externalLink("w-3.5 h-3.5")}
              </a>
            </Show>
          )}
        </Show>
      </div>
      <button type="button" onClick={props.onClose} class="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer">
        Close
      </button>
    </div>
  );
}
