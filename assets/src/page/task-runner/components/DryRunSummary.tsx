import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes } from "../helpers";
import type { DryRunPlan } from "../types";

interface DryRunSummaryProps {
  plan: DryRunPlan;
}

export function DryRunSummary(props: DryRunSummaryProps): JSX.Element {
  return (
    <div class="p-3 rounded-xl bg-slate-950/80 border border-indigo-500/30 space-y-2 text-[11px]">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold text-indigo-300">Dry-Run Diff:</span>
        <div class="flex flex-wrap items-center gap-3 font-mono">
          <span class="text-emerald-400">New: {props.plan.to_copy_count}</span>
          <span class="text-sky-400">Update: {props.plan.to_update_count}</span>
          <span class="text-slate-400">Skip: {props.plan.skipped_files}</span>
          <span class="text-rose-400">Delete: {props.plan.to_delete_count}</span>
          <span class="text-indigo-300">Transfer: {formatBytes(props.plan.total_bytes)}</span>
        </div>
      </div>
      <Show when={props.plan.errors && props.plan.errors.length > 0 ? props.plan.errors : null}>
        {(errors) => (
          <div class="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1">
            <div class="font-bold flex items-center gap-1.5">
              {Icons.alertTriangle("w-3.5 h-3.5 shrink-0 text-rose-400")}
              <span>{errors().length} error(s) during dry-run:</span>
            </div>
            <ul class="list-disc pl-4 space-y-0.5 text-[10px] font-mono text-rose-200/90 max-h-24 overflow-y-auto">
              <For each={errors()}>{(errLine) => <li>{errLine}</li>}</For>
            </ul>
          </div>
        )}
      </Show>
    </div>
  );
}
