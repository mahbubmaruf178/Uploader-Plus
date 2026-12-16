import { Show, createMemo, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { NotificationItem } from "@/types/app";
import { cleanCaller, formatLogDate, formatLogTime, getLevelMeta } from "../../helpers";
import { selectedLogSignal } from "../../signals";
import { CopyActionButton } from "./CopyActionButton";
import { copyNotificationLog, formatPrettyMessage } from "./detailHelpers";

function RawLogHeader(props: { log: NotificationItem; onClose: () => void }): JSX.Element {
  const meta = createMemo(() => getLevelMeta(props.log.severity || props.log.level));
  return (
    <div class="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
      <div class="flex items-center gap-2.5">
        <div class="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-base bg-slate-900 border border-slate-800 text-slate-300">
          {meta().icon("w-4 h-4")}
        </div>
        <div>
          <div class="flex items-center gap-2">
            <h3 class="text-base sm:text-lg font-bold text-white">Log Event Details</h3>
            <span class={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${meta().badge}`}>
              {meta().label}
            </span>
          </div>
          <p class="text-[11px] text-slate-400 font-mono">ID: {props.log.id}</p>
        </div>
      </div>
      <button type="button" onClick={props.onClose} class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/60 transition-colors">
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}

function RawLogMetaCards(props: { log: NotificationItem }): JSX.Element {
  const timeStr = () => formatLogTime(props.log.timestamp);
  const dateStr = () => formatLogDate(props.log.timestamp);
  const callerClean = () => cleanCaller(props.log.caller);
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">Timestamp</span>
        <span class="font-mono text-slate-200">{timeStr()} {dateStr() ? `· ${dateStr()}` : ""}</span>
        <span class="text-[10px] text-slate-500 font-mono block mt-0.5">{props.log.timestamp}</span>
      </div>
      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">Caller Location</span>
        <span class="font-mono text-indigo-300 break-all">{callerClean() || "—"}</span>
        <Show when={props.log.caller && props.log.caller !== callerClean()}>
          <span class="text-[10px] text-slate-500 font-mono block mt-0.5 truncate" title={props.log.caller}>{props.log.caller}</span>
        </Show>
      </div>
    </div>
  );
}

function RawLogFooter(props: { copied: boolean; onCopy: () => void; onClose: () => void }): JSX.Element {
  return (
    <div class="flex items-center justify-between pt-3 border-t border-slate-800 shrink-0">
      <button
        type="button"
        onClick={props.onCopy}
        class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors flex items-center gap-1.5"
      >
        <span>{props.copied ? Icons.check("w-3.5 h-3.5 text-emerald-400") : Icons.copy("w-3.5 h-3.5")}</span>
        <span>{props.copied ? "Copied!" : "Copy Full Log"}</span>
      </button>
      <button type="button" onClick={props.onClose} class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition-colors">
        Close
      </button>
    </div>
  );
}

export function RawLogDetailView(props: { log: NotificationItem }): JSX.Element {
  const [copiedLog, setCopiedLog] = createSignal(false);
  const prettyMessage = createMemo(() => formatPrettyMessage(props.log.message));
  const closeModal = () => { selectedLogSignal.value = null; };
  const onCopy = () => copyNotificationLog(props.log, setCopiedLog);

  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] flex flex-col">
        <RawLogHeader log={props.log} onClose={closeModal} />
        <div class="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin">
          <RawLogMetaCards log={props.log} />
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-xs font-bold text-slate-300 uppercase tracking-wider">Log Message Content</span>
              <CopyActionButton copied={copiedLog()} label="Copy" copiedLabel="Copied" onClick={onCopy} />
            </div>
            <pre class="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 whitespace-pre-wrap break-all max-h-72 overflow-y-auto leading-relaxed scrollbar-thin select-text">
              {prettyMessage()}
            </pre>
          </div>
        </div>
        <RawLogFooter copied={copiedLog()} onCopy={onCopy} onClose={closeModal} />
      </div>
    </div>
  );
}
