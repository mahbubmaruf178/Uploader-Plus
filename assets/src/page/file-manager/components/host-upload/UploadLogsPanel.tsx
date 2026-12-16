import { For, createEffect, type JSX } from "solid-js";

function getLogLineClass(log: string): string {
  if (log.includes("[ERROR]")) return "text-rose-400 font-bold";
  if (log.includes("[SUCCESS]") || log.includes("[LINK]")) return "text-emerald-400 font-bold";
  if (log.includes("[START]") || log.includes("[INIT]")) return "text-sky-400";
  if (log.includes("[PROGRESS]")) return "text-indigo-300";
  return "text-slate-300";
}

export function UploadLogsPanel(props: { logs: string[]; active: boolean }): JSX.Element {
  let logEndRef: HTMLDivElement | undefined;
  createEffect(() => {
    void props.logs;
    if (!props.active) return;
    queueMicrotask(() => logEndRef?.scrollIntoView({ behavior: "smooth" }));
  });
  return (
    <div class="space-y-1.5">
      <div class="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
        <span>Real-Time Logs</span>
        <span class="text-indigo-400 font-mono">{props.logs.length} events</span>
      </div>
      <div class="bg-slate-950 border border-slate-800 rounded-xl p-3.5 font-mono text-xs text-slate-300 h-44 overflow-y-auto space-y-1 thin-scroll select-text">
        <For each={props.logs}>{(log) => <div class={getLogLineClass(log)}>{log}</div>}</For>
        <div ref={logEndRef} />
      </div>
    </div>
  );
}
