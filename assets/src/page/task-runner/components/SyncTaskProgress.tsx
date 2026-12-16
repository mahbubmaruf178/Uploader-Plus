import { Show, type JSX } from "solid-js";
import { formatBytes } from "../helpers";
import type { LiveSyncProgress } from "../types";

interface SyncTaskProgressProps {
  progress: LiveSyncProgress;
}

export function SyncTaskProgress(props: SyncTaskProgressProps): JSX.Element {
  const isTransferPhase = () =>
    props.progress.phase === "transferring" ||
    (props.progress.active_transfers?.length ?? 0) > 0 ||
    (props.progress.total_bytes || 0) > 0 ||
    (props.progress.bytes_transferred || 0) > 0;

  return (
    <div class="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/30 space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span class="text-indigo-200 font-semibold truncate">
          [{(props.progress.phase || "working").toUpperCase()}]{" "}
          {props.progress.current_file || props.progress.current_folder || "Working..."}
        </span>
        <span class="font-mono text-indigo-300">
          <Show
            when={isTransferPhase()}
            fallback={
              <>
                {props.progress.phase === "deleting"
                  ? `${props.progress.deleted_files || 0} deleted`
                  : `${props.progress.checked_files || 0} file(s) checked`}
              </>
            }
          >
            {(props.progress.percent || 0).toFixed(1)}% ·{" "}
            {formatBytes(props.progress.bytes_transferred)} /{" "}
            {formatBytes(props.progress.total_bytes)}
            {props.progress.speed_bps > 0 ? ` · ${formatBytes(props.progress.speed_bps)}/s` : ""}
          </Show>
        </span>
      </div>
      <div class="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
        <Show
          when={isTransferPhase()}
          fallback={<div class="h-1.5 w-1/3 rounded-full bg-indigo-500/80 animate-pulse" />}
        >
          <div
            class="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400 transition-all"
            style={{ width: `${Math.max(4, Math.min(100, props.progress.percent))}%` }}
          />
        </Show>
      </div>
    </div>
  );
}
