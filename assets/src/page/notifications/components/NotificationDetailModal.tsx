import { Show, createMemo, createSignal, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import type { NotificationItem } from "@/types/app";
import { selectedLogSignal, viewTabSignal } from "../signals";
import {
  getLevelMeta,
  formatLogTime,
  formatLogDate,
  cleanCaller,
  parseFriendlyNotification,
} from "../helpers";

function NotificationDetailModalContent(props: { log: NotificationItem }): JSX.Element {
  const [copiedLog, setCopiedLog] = createSignal(false);
  const [copiedPath, setCopiedPath] = createSignal(false);
  const [showTechnical, setShowTechnical] = createSignal(false);

  const isRaw = () => viewTabSignal.value === "RAW_LOGS";
  const friendly = createMemo(() => parseFriendlyNotification(props.log));
  const meta = createMemo(() => getLevelMeta(props.log.severity || props.log.level));
  const timeStr = () => formatLogTime(props.log.timestamp);
  const dateStr = () => formatLogDate(props.log.timestamp);
  const callerClean = () => cleanCaller(props.log.caller);

  const prettyMessage = createMemo(() => {
    const raw = props.log.message || "";
    let formatted = raw;
    try {
      const jsonStart = raw.indexOf("{");
      if (jsonStart !== -1) {
        const candidate = raw.substring(jsonStart);
        const parsed = JSON.parse(candidate);
        formatted = raw.substring(0, jsonStart) + "\n" + JSON.stringify(parsed, null, 2);
      }
    } catch (_) {}
    return formatted;
  });

  const handleCopyLog = () => {
    const log = props.log;
    const label = log.type ? `${log.type} (${log.severity || "info"})` : `${log.level} [${log.caller}]`;
    const text = `[${log.timestamp}] [${label}]\n${log.title ? `${log.title}\n` : ""}${log.message || ""}`;
    void navigator.clipboard.writeText(text);
    setCopiedLog(true);
    setTimeout(() => setCopiedLog(false), 2000);
  };

  const handleCopyPath = (path: string) => {
    void navigator.clipboard.writeText(path);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 2000);
  };

  const closeModal = () => {
    selectedLogSignal.value = null;
  };

  return (
    <Show
      when={!isRaw() && friendly()}
      fallback={
        /* 1. Raw Developer View (when in Developer Logs tab) */
        <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
          <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] flex flex-col">
            <div class="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
              <div class="flex items-center gap-2.5">
                <div class="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-base bg-slate-900 border border-slate-800 text-slate-300">
                  {meta().icon("w-4 h-4")}
                </div>
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="text-base sm:text-lg font-bold text-white">Log Event Details</h3>
                    <span
                      class={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${meta().badge}`}
                    >
                      {meta().label}
                    </span>
                  </div>
                  <p class="text-[11px] text-slate-400 font-mono">ID: {props.log.id}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/60 transition-colors"
              >
                {Icons.close("w-4 h-4")}
              </button>
            </div>

            <div class="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
                  <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                    Timestamp
                  </span>
                  <span class="font-mono text-slate-200">
                    {timeStr()} {dateStr() ? `· ${dateStr()}` : ""}
                  </span>
                  <span class="text-[10px] text-slate-500 font-mono block mt-0.5">{props.log.timestamp}</span>
                </div>

                <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
                  <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                    Caller Location
                  </span>
                  <span class="font-mono text-indigo-300 break-all">{callerClean() || "—"}</span>
                  <Show when={props.log.caller && props.log.caller !== callerClean()}>
                    <span class="text-[10px] text-slate-500 font-mono block mt-0.5 truncate" title={props.log.caller}>
                      {props.log.caller}
                    </span>
                  </Show>
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <span class="text-xs font-bold text-slate-300 uppercase tracking-wider">Log Message Content</span>
                  <button
                    type="button"
                    onClick={handleCopyLog}
                    class="text-xs text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1"
                  >
                    <Show
                      when={copiedLog()}
                      fallback={
                        <span class="flex items-center gap-1">
                          {Icons.copy("w-3 h-3")} Copy
                        </span>
                      }
                    >
                      <span class="flex items-center gap-1 text-emerald-400">
                        {Icons.check("w-3 h-3")} Copied
                      </span>
                    </Show>
                  </button>
                </div>
                <pre class="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 whitespace-pre-wrap break-all max-h-72 overflow-y-auto leading-relaxed scrollbar-thin select-text">
                  {prettyMessage()}
                </pre>
              </div>
            </div>

            <div class="flex items-center justify-between pt-3 border-t border-slate-800 shrink-0">
              <button
                type="button"
                onClick={handleCopyLog}
                class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <span>{copiedLog() ? Icons.check("w-3.5 h-3.5 text-emerald-400") : Icons.copy("w-3.5 h-3.5")}</span>
                <span>{copiedLog() ? "Copied!" : "Copy Full Log"}</span>
              </button>

              <button
                type="button"
                onClick={closeModal}
                class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      }
    >
      {(f) => (
        /* 2. Consumer User-Friendly Notification Modal */
        <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div class="bg-[#0D1424] border border-slate-800 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl space-y-5 max-h-[90dvh] flex flex-col">
            {/* Header */}
            <div class="flex items-start justify-between pb-4 border-b border-slate-800/80 shrink-0">
              <div class="flex items-center gap-3.5">
                <div
                  class={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md border ${f().iconBg}`}
                >
                  {f().icon("w-6 h-6")}
                </div>
                <div>
                  <div class="flex items-center gap-2 mb-1">
                    <span
                      class={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider ${f().badgeClass}`}
                    >
                      {f().badgeLabel}
                    </span>
                    <span class="text-xs text-slate-400 font-medium">{f().relativeTime}</span>
                  </div>
                  <h3 class="text-base sm:text-lg font-bold text-white tracking-tight leading-snug break-words">
                    {f().title}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                class="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                title="Close"
              >
                {Icons.close("w-4 h-4")}
              </button>
            </div>

            {/* Scrollable Content */}
            <div class="space-y-4 overflow-y-auto overflow-x-hidden pr-1 flex-1 scrollbar-thin">
              {/* Friendly Description Card */}
              <div class="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-4 overflow-hidden">
                <p class="text-xs sm:text-sm text-slate-200 font-normal leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  {f().description}
                </p>
              </div>

              {/* Structured Info Grid */}
              <div class="grid grid-cols-2 gap-3 text-xs">
                {/* Host / Source */}
                <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-3">
                  <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                    Service / Host
                  </span>
                  <span class="font-semibold text-slate-200">{f().host || "System"}</span>
                </div>

                {/* File Size */}
                <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-3">
                  <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                    File Size
                  </span>
                  <span class="font-semibold text-slate-200">{f().size || "N/A"}</span>
                </div>

                {/* Exact Timestamp */}
                <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-3 col-span-2">
                  <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                    Event Timestamp
                  </span>
                  <span class="font-mono text-slate-300 text-[11px]">
                    {timeStr()} {dateStr() ? `· ${dateStr()}` : ""}
                  </span>
                </div>

                {/* Saved Path (if available) */}
                <Show when={f().savedPath}>
                  <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-3 col-span-2 space-y-1.5">
                    <div class="flex items-center justify-between">
                      <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        Saved Location
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyPath(f().savedPath)}
                        class="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1"
                      >
                        <Show
                          when={copiedPath()}
                          fallback={
                            <span class="flex items-center gap-1">
                              {Icons.copy("w-3 h-3")} Copy Path
                            </span>
                          }
                        >
                          <span class="flex items-center gap-1 text-emerald-400">
                            {Icons.check("w-3 h-3")} Path Copied
                          </span>
                        </Show>
                      </button>
                    </div>
                    <div class="font-mono text-[11px] text-slate-300 break-all bg-slate-950 p-2 rounded-lg border border-slate-800/60 select-all">
                      {f().savedPath}
                    </div>
                  </div>
                </Show>

                {/* Watch / Video URL (if available) */}
                <Show when={f().url}>
                  <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-3 col-span-2 space-y-1.5">
                    <div class="flex items-center justify-between">
                      <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        Direct Watch URL
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyPath(f().url)}
                        class="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1"
                      >
                        <Show
                          when={copiedPath()}
                          fallback={
                            <span class="flex items-center gap-1">
                              {Icons.copy("w-3 h-3")} Copy Link
                            </span>
                          }
                        >
                          <span class="flex items-center gap-1 text-emerald-400">
                            {Icons.check("w-3 h-3")} Copied
                          </span>
                        </Show>
                      </button>
                    </div>
                    <a
                      href={f().url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="font-mono text-[11px] text-indigo-400 hover:underline break-all flex items-center justify-between bg-slate-950 p-2 rounded-lg border border-slate-800/60"
                    >
                      <span class="truncate">{f().url}</span>
                      {Icons.externalLink("w-3.5 h-3.5 ml-1 shrink-0")}
                    </a>
                  </div>
                </Show>
              </div>

              {/* Collapsible Developer Diagnostics */}
              <div class="pt-2 border-t border-slate-800/60">
                <button
                  type="button"
                  onClick={() => setShowTechnical(!showTechnical())}
                  class="w-full text-left flex items-center justify-between py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <span class="flex items-center gap-1.5">
                    {Icons.wrench("w-3.5 h-3.5")}
                    <span>Developer Diagnostics</span>
                  </span>
                  <span class="text-xs text-slate-500 font-mono inline-flex items-center gap-1">
                    <span>{showTechnical() ? "Hide" : "Show"}</span>
                    {showTechnical() ? Icons.chevronUp("w-3 h-3") : Icons.chevronDown("w-3 h-3")}
                  </span>
                </button>

                <Show when={showTechnical()}>
                  <div class="mt-2.5 p-3.5 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5 text-xs font-mono animate-fadeIn">
                    <div class="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        <Show
                          when={props.log.type}
                          fallback={
                            <>
                              Caller: <span class="text-indigo-300">{callerClean() || "—"}</span>
                            </>
                          }
                        >
                          Event: <span class="text-indigo-300">{props.log.type}</span>
                          <Show when={props.log.task_id}>
                            {" "}
                            · Task: <span class="text-slate-300">{props.log.task_id}</span>
                          </Show>
                        </Show>
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyLog}
                        class="text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1"
                      >
                        <Show
                          when={copiedLog()}
                          fallback={
                            <span class="flex items-center gap-1">
                              {Icons.copy("w-3 h-3")} Copy Raw
                            </span>
                          }
                        >
                          <span class="flex items-center gap-1 text-emerald-400">
                            {Icons.check("w-3 h-3")} Copied
                          </span>
                        </Show>
                      </button>
                    </div>
                    <pre class="text-[11px] text-slate-300 whitespace-pre-wrap break-all leading-relaxed bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80 max-h-40 overflow-y-auto select-text">
                      {prettyMessage()}
                    </pre>
                  </div>
                </Show>
              </div>
            </div>

            {/* Footer Actions */}
            <div class="flex items-center justify-between pt-3 border-t border-slate-800/80 shrink-0">
              <div>
                <Show when={f().action}>
                  {(action) => (
                    <Show
                      when={action().url}
                      fallback={
                        <A
                          href={action().href || "/"}
                          onClick={closeModal}
                          class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{action().label}</span>
                          {Icons.chevronRight("w-3.5 h-3.5")}
                        </A>
                      }
                    >
                      <a
                        href={action().url}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>{action().label}</span>
                        {Icons.externalLink("w-3.5 h-3.5")}
                      </a>
                    </Show>
                  )}
                </Show>
              </div>

              <button
                type="button"
                onClick={closeModal}
                class="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}

export function NotificationDetailModal(): JSX.Element {
  return (
    <Show when={selectedLogSignal.value} keyed>
      {(log) => <NotificationDetailModalContent log={log} />}
    </Show>
  );
}

export default NotificationDetailModal;
