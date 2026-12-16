import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { UploadTask } from "@/types/app";
import { formatBytes, getHostBadgeMeta } from "../../helpers";
import { getUploadStatusBadgeClass, isCopyTask } from "./inspectorHelpers";

export function InspectorHeader(props: { isCopy: boolean; onClose: () => void }): JSX.Element {
  return (
    <div class="p-4 sm:p-6 border-b border-slate-800 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span class="text-indigo-400 font-bold inline-flex">
          {props.isCopy ? Icons.refresh("w-4 h-4") : Icons.cloudUpload("w-4 h-4")}
        </span>
        <h2 class="text-sm font-bold text-slate-200">
          {props.isCopy ? "Copy / Transfer Task Details" : "Upload Task Details"}
        </h2>
      </div>
      <button
        onClick={props.onClose}
        class="text-slate-500 hover:text-slate-300 p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}

function TaskBadgeRow(props: { hostname?: string; status: string }): JSX.Element {
  const hostMeta = () => getHostBadgeMeta(props.hostname);
  const statusLabel = () => (props.status === "CANCELLED" ? "USER CANCELED" : props.status);
  return (
    <div class="flex flex-wrap items-center gap-2">
      <span class={`px-2 py-0.5 rounded text-[9px] font-bold ${hostMeta().cls} uppercase inline-flex items-center gap-1`}>
        {hostMeta().icon("w-3 h-3")}
        <span>{hostMeta().label}</span>
      </span>
      <span class={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${getUploadStatusBadgeClass(props.status)}`}>
        {statusLabel()}
      </span>
    </div>
  );
}

export function InspectorTaskSummary(props: { task: UploadTask }): JSX.Element {
  return (
    <div class="space-y-1">
      <TaskBadgeRow hostname={props.task.hostname} status={props.task.status} />
      <h3 class="font-bold text-slate-200 text-sm break-all leading-snug pt-1">{props.task.name}</h3>
      <Show when={props.task.accountTitle}>
        <div class="text-[11px] text-slate-400">
          Account: <strong class="text-slate-200">{props.task.accountTitle}</strong>
        </div>
      </Show>
      <span
        class="block font-mono text-[10px] text-slate-500 truncate select-all mt-1 bg-slate-900/60 p-2 rounded-lg border border-slate-800/60"
        title={props.task.id}
      >
        ID: {props.task.id}
      </span>
    </div>
  );
}

function ProgressByteStats(props: { total: number; uploaded: number }): JSX.Element {
  return (
    <div class="grid grid-cols-2 gap-2 text-[10px] text-slate-400 font-medium font-mono pt-1">
      <div>
        TOTAL:{" "}
        <span class="text-slate-200 font-bold">
          {props.total > 0 ? formatBytes(props.total) : "—"}
        </span>
      </div>
      <div>
        UPLOADED: <span class="text-slate-200 font-bold">{formatBytes(props.uploaded)}</span>
      </div>
    </div>
  );
}

export function InspectorProgressBox(props: { task: UploadTask }): JSX.Element {
  const pct = () => ((props.task.progress || 0) * 100).toFixed(1);
  const totalBytes = () => props.task.total || props.task.size || 0;

  return (
    <div class="bg-slate-950/60 border border-slate-800/80 p-4 rounded-2xl space-y-3 shadow-inner">
      <div class="flex justify-between items-center text-xs font-semibold">
        <span class="text-slate-400">{isCopyTask(props.task) ? "Transfer Progress" : "Upload Progress"}</span>
        <span class="text-emerald-400 font-bold font-mono">{pct()}%</span>
      </div>
      <div class="h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
        <div class="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 rounded-full transition-all duration-300" style={{ width: `${(props.task.progress || 0) * 100}%` }} />
      </div>
      <ProgressByteStats total={totalBytes()} uploaded={props.task.uploaded || 0} />
    </div>
  );
}
