import { Show, type JSX } from "solid-js";
import type { UploadTask } from "@/types/app";
import { formatUploadRoute } from "../../helpers";

function InspectorStatusNotices(props: { task: UploadTask }): JSX.Element {
  return (
    <>
      <Show when={props.task.status === "CANCELLED"}>
        <div class="bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl text-amber-300 space-y-1">
          <div class="text-[10px] font-bold uppercase tracking-wider">Status</div>
          <p class="text-[11px] font-mono">Canceled by user</p>
        </div>
      </Show>
      <Show when={props.task.status === "FAILED" && props.task.error}>
        <div class="bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl text-rose-300 space-y-1">
          <div class="text-[10px] font-bold uppercase tracking-wider">Status / Error Details</div>
          <p class="text-[11px] font-mono">{props.task.error}</p>
        </div>
      </Show>
    </>
  );
}

export function InspectorRouteDetails(props: { task: UploadTask }): JSX.Element {
  const route = () => formatUploadRoute(props.task);

  return (
    <div class="space-y-3 text-xs">
      <div class="bg-slate-900/40 p-3 rounded-xl border border-slate-800/60 space-y-2">
        <div class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Transfer Route</div>
        <div class="space-y-1.5 text-[11px]">
          <div class="flex items-start justify-between gap-2">
            <span class="text-slate-500 shrink-0">Source:</span>
            <span class="text-slate-200 font-medium text-right break-all">{route().sourceDisplay}</span>
          </div>
          <div class="flex items-start justify-between gap-2">
            <span class="text-slate-500 shrink-0">Destination:</span>
            <span class="text-sky-300 font-medium text-right break-all">{route().destDisplay}</span>
          </div>
        </div>
      </div>
      <div class="bg-slate-900/40 p-3 rounded-xl border border-slate-800/60 space-y-2">
        <div class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Source Path / URL</div>
        <p class="text-slate-300 font-mono text-[11px] break-all">{props.task.filePath || "—"}</p>
      </div>
      <InspectorStatusNotices task={props.task} />
    </div>
  );
}
