import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes } from "../../helpers";
import { ACTION_BADGE, type DryRunSummary } from "./types";

export function DryRunPreview(props: { plan: DryRunSummary }): JSX.Element {
  return (
    <div class="rounded-xl bg-slate-950/80 border border-indigo-500/30 p-3.5 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold text-indigo-300">Dry-Run Sync Plan Preview</span>
        <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span class="text-emerald-400">Copy: {props.plan.to_copy_count}</span>
          <span class="text-sky-400">Update: {props.plan.to_update_count}</span>
          <span class="text-slate-400">Skip: {props.plan.skipped_files}</span>
          <span class="text-rose-400">Delete: {props.plan.to_delete_count}</span>
          <span class="text-indigo-300">Transfer: {formatBytes(props.plan.total_bytes)}</span>
        </div>
      </div>

      <Show when={(props.plan.errors || []).length > 0}>
        <div class="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1">
          <div class="font-bold text-[11px] flex items-center gap-1.5">
            {Icons.alertTriangle("w-3.5 h-3.5 shrink-0 text-rose-400")}
            <span>
              {(props.plan.errors || []).length} error(s) occurred while scanning folders:
            </span>
          </div>
          <ul class="list-disc pl-4 space-y-0.5 text-[10px] font-mono text-rose-200/90 max-h-24 overflow-y-auto">
            <For each={props.plan.errors || []}>{(errLine) => <li>{errLine}</li>}</For>
          </ul>
        </div>
      </Show>

      <Show
        when={(props.plan.planned_actions || []).length > 0}
        fallback={
          <Show
            when={(props.plan.errors || []).length === 0}
            fallback={
              <div class="text-[11px] text-rose-300 font-semibold">
                Dry-run could not complete cleanly due to errors above.
              </div>
            }
          >
            <div class="text-[11px] text-emerald-400">
              Destination is already in sync with source — 0 changes needed!
            </div>
          </Show>
        }
      >
        <div class="max-h-44 overflow-y-auto divide-y divide-slate-800/60 border border-slate-800 rounded-lg">
          <For each={props.plan.planned_actions || []}>
            {(act) => (
              <div class="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase shrink-0 ${
                      ACTION_BADGE[act.action] || "bg-slate-800 text-slate-300 border-slate-700"
                    }`}
                  >
                    {act.action}
                  </span>
                  <span class="font-mono text-slate-200 truncate" title={act.rel_path}>
                    {act.rel_path}
                  </span>
                </div>
                <span class="text-[10px] text-slate-500 shrink-0">
                  {act.size ? formatBytes(act.size) : act.reason || ""}
                </span>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
