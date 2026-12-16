import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";
import { classifyClientSide } from "../../helpers";
import { StatusBadge } from "../StatusBadge";
import { engineBadgeClass, engineBadgeIcon, engineBadgeLabel } from "./helpers";

export function TaskCardHeader(props: { task: DownloadTask }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1.5">
      <span class={`px-2 py-0.5 rounded text-[9px] font-bold uppercase flex items-center gap-1 ${engineBadgeClass(props.task.engine)}`}>
        <span class="inline-flex">{engineBadgeIcon(props.task.engine)}</span>
        <span>{engineBadgeLabel(props.task)}</span>
      </span>
      <span class="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-800/90 text-slate-300 border border-slate-700/70">
        {classifyClientSide(props.task)}
      </span>
      <Show when={(props.task.connections || 0) > 0 && props.task.engine === "HTTP"}>
        <span
          class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-mono inline-flex items-center gap-1"
          title="Parallel Connections + Dynamic Work-Stealing"
        >
          {Icons.zap("w-2.5 h-2.5")}
          <span>{props.task.connections}x</span>
        </span>
      </Show>
      <h3 class="font-semibold text-slate-200 text-xs truncate max-w-sm sm:max-w-md lg:max-w-xl" title={props.task.name}>
        {props.task.name}
      </h3>
      <StatusBadge status={props.task.status} />
    </div>
  );
}
