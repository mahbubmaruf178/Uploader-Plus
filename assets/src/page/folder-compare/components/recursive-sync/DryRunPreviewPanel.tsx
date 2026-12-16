import { For, Show, type JSX } from "solid-js";
import { formatBytes } from "../../diff";
import type { SyncDryRunSummary } from "./types";

interface DryRunPreviewPanelProps {
  error: string | null;
  result: SyncDryRunSummary | null;
}

export function DryRunPreviewPanel(props: DryRunPreviewPanelProps): JSX.Element {
  return (
    <>
      <Show when={props.error}>
        <div class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {props.error}
        </div>
      </Show>

      <Show when={props.result}>
        {(dr) => (
          <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <div class="grid grid-cols-4 gap-2 text-center">
              <div class="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                <div class="text-sm font-extrabold text-emerald-300">{dr().to_copy_count}</div>
                <div class="text-[10px] text-emerald-400">Copy</div>
              </div>
              <div class="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25">
                <div class="text-sm font-extrabold text-amber-300">{dr().to_update_count}</div>
                <div class="text-[10px] text-amber-400">Update</div>
              </div>
              <div class="p-2 rounded-lg bg-slate-800/70 border border-slate-700">
                <div class="text-sm font-extrabold text-slate-300">{dr().skipped_files}</div>
                <div class="text-[10px] text-slate-400">Skip</div>
              </div>
              <div class="p-2 rounded-lg bg-rose-500/10 border border-rose-500/25">
                <div class="text-sm font-extrabold text-rose-300">{dr().to_delete_count}</div>
                <div class="text-[10px] text-rose-400">Delete</div>
              </div>
            </div>
            <Show when={(dr().planned_actions?.length || 0) > 0}>
              <div class="max-h-36 overflow-y-auto space-y-1 text-[11px] font-mono pt-1">
                <For each={(dr().planned_actions || []).slice(0, 40)}>
                  {(act) => (
                    <div class="flex items-center justify-between gap-2 text-slate-300">
                      <span class="truncate">
                        <span class="uppercase font-bold text-indigo-400 mr-1.5">
                          [{act.action}]
                        </span>
                        {act.rel_path}
                      </span>
                      <Show when={act.size}>
                        <span class="text-slate-500 shrink-0">{formatBytes(act.size || 0)}</span>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        )}
      </Show>
    </>
  );
}
