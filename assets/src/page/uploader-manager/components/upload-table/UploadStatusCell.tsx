import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { UploadTask } from "@/types/app";
import { formatSpeed } from "../../helpers";

function statusTextClass(status: string): string {
  if (status === "COMPLETED") return "text-emerald-400";
  if (status === "UPLOADING") return "text-blue-400";
  if (status === "QUEUED") return "text-indigo-400";
  if (status === "FAILED") return "text-rose-400";
  return "text-amber-400";
}

function UploadProgressHeader(props: { task: UploadTask }): JSX.Element {
  const isUploading = () => props.task.status === "UPLOADING";
  const isQueued = () => props.task.status === "QUEUED";
  return (
    <div class="flex items-center justify-between text-[11px]">
      <span class={`font-bold ${statusTextClass(props.task.status)}`}>
        {props.task.status === "CANCELLED" ? "USER CANCELED" : props.task.status}
      </span>
      <Show when={isUploading()}>
        <span class="font-mono text-slate-400 text-[10px]">
          {typeof props.task.percent === "number" ? props.task.percent.toFixed(1) : 0}% · {formatSpeed(props.task.speed)}
        </span>
      </Show>
      <Show when={isQueued()}>
        <span class="font-mono text-indigo-400/80 text-[10px]">In Queue (Waiting for slot)</span>
      </Show>
    </div>
  );
}

export function UploadStatusCell(props: { task: UploadTask }): JSX.Element {
  return (
    <td class="py-3.5 px-4 min-w-[220px]">
      <div class="space-y-1">
        <UploadProgressHeader task={props.task} />
        <Show when={props.task.status === "UPLOADING"}>
          <div class="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden border border-slate-800/60">
            <div class="bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${props.task.percent || 0}%` }} />
          </div>
        </Show>
        <Show when={props.task.status === "QUEUED"}>
          <div class="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden border border-slate-800/60">
            <div class="bg-indigo-500/40 h-1.5 rounded-full w-full animate-pulse" />
          </div>
        </Show>
        <Show when={props.task.status === "CANCELLED"}>
          <div class="text-[10px] text-amber-400/80 truncate max-w-xs">Canceled by user</div>
        </Show>
        <Show when={props.task.status === "FAILED" && props.task.error}>
          <div class="text-[10px] text-rose-400 truncate max-w-xs flex items-center gap-1" title={props.task.error}>
            {Icons.alertTriangle("w-3 h-3 shrink-0")}<span>{props.task.error}</span>
          </div>
        </Show>
      </div>
    </td>
  );
}
