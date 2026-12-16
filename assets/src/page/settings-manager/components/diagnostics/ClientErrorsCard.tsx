import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { ClientErrorRecord } from "@/types/app";
import type { DiagnosticsController } from "./useDiagnostics";

function ClientErrorsHeaderActions(props: { ctrl: DiagnosticsController }): JSX.Element {
  return (
    <div class="flex items-center gap-2">
      <button
        type="button"
        onClick={() => void props.ctrl.loadClientErrors()}
        disabled={props.ctrl.loadingClientErrors()}
        class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
      >
        {Icons.refresh("w-3.5 h-3.5")}
        <span>{props.ctrl.loadingClientErrors() ? "Loading..." : "Refresh"}</span>
      </button>
      <Show when={props.ctrl.clientErrors().length > 0}>
        <button
          type="button"
          onClick={() => void props.ctrl.handleClearClientErrors()}
          class="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
        >
          {Icons.trash("w-3.5 h-3.5")}
          <span>Clear All</span>
        </button>
      </Show>
    </div>
  );
}

function ClientErrorsHeader(props: { ctrl: DiagnosticsController }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center shrink-0 text-rose-400">
          {Icons.alertTriangle("w-5 h-5")}
        </div>
        <div>
          <h2 class="text-base font-bold text-white tracking-tight">
            Stored Frontend UI Errors ({props.ctrl.clientErrors().length})
          </h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Errors caught by SolidJS Error Boundaries &amp; global handlers, stored in SQLite and{" "}
            <code>data/crashes/</code>
          </p>
        </div>
      </div>
      <ClientErrorsHeaderActions ctrl={props.ctrl} />
    </div>
  );
}

function ClientErrorMeta(props: { err: ClientErrorRecord }): JSX.Element {
  return (
    <div class="min-w-0 space-y-1">
      <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
        <span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold">#{props.err.id}</span>
        <span class="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">{props.err.boundary}</span>
        <Show when={props.err.route}><span class="text-slate-400">{props.err.route}</span></Show>
        <span class="text-slate-500">{props.err.created_at}</span>
      </div>
      <div class="text-xs font-mono text-rose-200 break-all">{props.err.message}</div>
    </div>
  );
}

function ClientErrorRow(props: {
  err: ClientErrorRecord;
  isOpen: boolean;
  onToggle: () => void;
}): JSX.Element {
  return (
    <div class="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3 space-y-2">
      <div class="flex items-start justify-between gap-2">
        <ClientErrorMeta err={props.err} />
        <Show when={props.err.stack || props.err.component_stack}>
          <button type="button" onClick={() => props.onToggle()} class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 shrink-0 cursor-pointer">
            {props.isOpen ? "Hide Stack" : "Stack"}
          </button>
        </Show>
      </div>
      <Show when={props.isOpen}>
        <pre class="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400 overflow-x-auto max-h-44 whitespace-pre-wrap break-all">
          {props.err.stack || ""}{props.err.component_stack ? `\n\nComponent Stack:\n${props.err.component_stack}` : ""}
        </pre>
      </Show>
    </div>
  );
}

export function ClientErrorsCard(props: { ctrl: DiagnosticsController }): JSX.Element {
  const emptyBox = (
    <div class="p-6 rounded-xl bg-slate-900/50 border border-slate-800/70 text-center text-xs text-slate-400">
      No frontend UI errors recorded. Any component or route crash will be automatically captured here.
    </div>
  );
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-4">
      <ClientErrorsHeader ctrl={props.ctrl} />
      <Show when={props.ctrl.clientErrors().length > 0} fallback={emptyBox}>
        <div class="space-y-2 max-h-80 overflow-y-auto scrollbar-thin pr-1">
          <For each={props.ctrl.clientErrors()}>
            {(err) => (
              <ClientErrorRow
                err={err}
                isOpen={props.ctrl.expandedErrId() === err.id}
                onToggle={() => props.ctrl.setExpandedErrId(props.ctrl.expandedErrId() === err.id ? null : err.id)}
              />
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
