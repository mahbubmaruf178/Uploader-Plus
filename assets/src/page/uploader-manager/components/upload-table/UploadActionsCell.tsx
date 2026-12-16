import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { UploadTask } from "@/types/app";
import { canRetryUpload } from "../../helpers";
import {
  handleCancelUpload,
  handleDeleteUpload,
  handleRetryUpload,
  linkHealthMapSignal,
} from "../../signals";

function LinkHealthBadge(props: { taskId: string }): JSX.Element {
  const badgeCls = (status: string) =>
    status === "alive"
      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
      : status === "dead"
        ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
        : "bg-amber-500/10 text-amber-400 border-amber-500/30";
  return (
    <Show when={linkHealthMapSignal.value[props.taskId]}>
      {(lh) => (
        <span title={lh().reason || `HTTP ${lh().http_status || ""}`} class={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${badgeCls(lh().status)}`}>
          {lh().status}
        </span>
      )}
    </Show>
  );
}

function DeadLinkReuploadBtn(props: { task: UploadTask }): JSX.Element {
  return (
    <Show when={linkHealthMapSignal.value[props.task.id]?.status === "dead"}>
      <button
        type="button"
        onClick={() => handleRetryUpload(props.task)}
        class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition-colors cursor-pointer"
        title="Link appears dead — click to re-upload"
      >
        {Icons.refresh("w-3 h-3")}<span>Re-Upload</span>
      </button>
    </Show>
  );
}

function TaskResultLink(props: { url?: string }): JSX.Element {
  return (
    <Show when={props.url}>
      <a
        href={props.url}
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 transition-colors"
      >
        <span>Open URL</span>{Icons.externalLink("w-3 h-3")}
      </a>
    </Show>
  );
}

export function UploadActionsCell(props: { task: UploadTask }): JSX.Element {
  const active = () => props.task.status === "UPLOADING" || props.task.status === "QUEUED";
  return (
    <td class="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
      <div class="inline-flex items-center justify-end gap-1.5">
        <LinkHealthBadge taskId={props.task.id} />
        <DeadLinkReuploadBtn task={props.task} />
        <TaskResultLink url={props.task.resultUrl} />
        <Show when={active()}>
          <button onClick={() => handleCancelUpload(props.task)} class="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/20 text-[11px] font-bold transition-colors cursor-pointer" title="Pause / Cancel Upload">
            {Icons.pause("w-3.5 h-3.5")}
          </button>
        </Show>
        <Show when={canRetryUpload(props.task)}>
          <button onClick={() => handleRetryUpload(props.task)} class="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 border border-indigo-500/20 text-[11px] font-bold transition-colors cursor-pointer" title="Retry Upload">
            {Icons.refresh("w-3.5 h-3.5")}
          </button>
        </Show>
        <button onClick={() => void handleDeleteUpload(props.task)} class="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 text-[11px] transition-colors cursor-pointer" title="Delete Task">
          {Icons.trash("w-3.5 h-3.5")}
        </button>
      </div>
    </td>
  );
}
