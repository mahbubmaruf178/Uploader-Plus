import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";
import { formatETA, formatSpeed, isDownloadingStatus } from "../../helpers";

function TaskErrorAlert(props: { status: string; error?: string }): JSX.Element {
  return (
    <Show when={props.status === "FAILED" && props.error}>
      <div class="mt-2 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 font-mono flex items-center gap-1.5 truncate" title={props.error}>
        {Icons.alertTriangle("w-3.5 h-3.5 text-rose-400 shrink-0")}
        <span class="truncate">{props.error}</span>
      </div>
    </Show>
  );
}

export function TaskCardProgress(props: { task: DownloadTask }): JSX.Element {
  const etaText = () =>
    isDownloadingStatus(props.task.status) && (props.task.eta || 0) > 0 ? formatETA(props.task.eta) : "—";

  return (
    <>
      <div class="mt-2.5 h-1.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800/60">
        <div
          class="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 rounded-full transition-all duration-300"
          style={{ width: `${(props.task.progress || 0) * 100}%` }}
        />
      </div>
      <div class="flex flex-wrap items-center gap-3 sm:gap-4 mt-2 text-[10px] text-slate-400 font-semibold font-mono">
        <span class="text-emerald-400 flex items-center gap-1"><span>↓</span><span>{formatSpeed(props.task.speedDl || 0)}</span></span>
        <Show when={props.task.engine === "TORRENT"}>
          <span class="text-blue-400 flex items-center gap-1"><span>↑</span><span>{formatSpeed(props.task.speedUl || 0)}</span></span>
        </Show>
        <span class="inline-flex items-center gap-1">
          {Icons.clock("w-3 h-3 text-slate-500")}
          <span>ETA: {etaText()}</span>
        </span>
      </div>
      <TaskErrorAlert status={props.task.status} error={props.task.error} />
    </>
  );
}
