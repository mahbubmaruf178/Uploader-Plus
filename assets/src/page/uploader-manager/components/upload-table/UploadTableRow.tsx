import { createMemo, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { UploadTask } from "@/types/app";
import { formatBytes, formatUploadRoute } from "../../helpers";
import { contextMenuSignal, selectedTaskIdSignal } from "../../signals";
import HostBadge from "../HostBadge";
import { UploadActionsCell } from "./UploadActionsCell";
import { UploadStatusCell } from "./UploadStatusCell";

function openTaskContextMenu(e: MouseEvent, task: UploadTask): void {
  e.preventDefault();
  e.stopPropagation();
  contextMenuSignal.value = {
    x: Math.min(e.clientX, window.innerWidth - 220),
    y: Math.min(e.clientY, window.innerHeight - 220),
    task,
  };
}

function isCopyTask(task: UploadTask): boolean {
  return (
    task.source === "COPY" ||
    String(task.id || "").includes("copy") ||
    String(task.filePath || "").startsWith("[")
  );
}

function TaskRouteCell(props: {
  task: UploadTask;
  route: ReturnType<typeof formatUploadRoute>;
}): JSX.Element {
  return (
    <td class="py-3.5 px-4">
      <div class="flex items-center gap-2.5">
        <span class="inline-flex shrink-0">
          {isCopyTask(props.task) ? Icons.refresh("w-4 h-4 text-indigo-400") : Icons.film("w-4 h-4 text-purple-400")}
        </span>
        <div class="min-w-0">
          <div class="font-bold text-slate-200 truncate max-w-xs sm:max-w-md" title={props.route.taskName}>
            {props.route.taskName}
          </div>
          <div class="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium max-w-xs sm:max-w-lg" title={props.route.tooltip}>
            <span class="text-slate-400 truncate max-w-[160px] sm:max-w-[210px]">{props.route.sourceDisplay}</span>
            <span class="text-indigo-400 font-bold shrink-0">→</span>
            <span class="text-sky-300/90 truncate max-w-[160px] sm:max-w-[210px]">{props.route.destDisplay}</span>
          </div>
        </div>
      </div>
    </td>
  );
}

export function UploadTableRow(props: { task: UploadTask; selected: boolean }): JSX.Element {
  const route = createMemo(() => formatUploadRoute(props.task));
  const sizeBytes = () => props.task.size || props.task.total || 0;
  return (
    <tr
      onClick={() => { selectedTaskIdSignal.value = selectedTaskIdSignal.value === props.task.id ? null : props.task.id; }}
      onContextMenu={(e) => openTaskContextMenu(e, props.task)}
      class={`cursor-pointer hover:bg-slate-800/20 transition-colors ${props.selected ? "bg-indigo-500/10" : ""}`}
    >
      <TaskRouteCell task={props.task} route={route()} />
      <td class="py-3.5 px-4 whitespace-nowrap">
        <HostBadge hostname={props.task.hostname} accountTitle={props.task.accountTitle} folderLabel={route().destFolder} />
      </td>
      <td class="py-3.5 px-4 whitespace-nowrap text-slate-300 font-mono">
        {sizeBytes() > 0 ? formatBytes(sizeBytes()) : "—"}
      </td>
      <UploadStatusCell task={props.task} />
      <UploadActionsCell task={props.task} />
    </tr>
  );
}
