import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";
import { canPauseDownload, canResumeDownload } from "../../helpers";
import { handlePause, handleResume, openDeleteModal, openRefreshUrlModal } from "../../signals";

function TaskIconButton(props: { onClick: () => void; class: string; title: string; icon: JSX.Element }): JSX.Element {
  return (
    <button onClick={() => props.onClick()} class={`p-2 rounded-lg border transition-colors text-xs cursor-pointer ${props.class}`} title={props.title}>
      {props.icon}
    </button>
  );
}

export function TaskCardActions(props: { task: DownloadTask }): JSX.Element {
  return (
    <div class="flex items-center gap-1.5 pt-1 shrink-0" onClick={(e) => e.stopPropagation()}>
      <Show when={props.task.engine === "HTTP" && props.task.status !== "COMPLETED"}>
        <TaskIconButton onClick={() => openRefreshUrlModal(props.task)} class="bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 border-indigo-500/20" title="Refresh Download Address" icon={Icons.refresh("w-3.5 h-3.5")} />
      </Show>
      <Show when={canPauseDownload(props.task.status)}>
        <TaskIconButton onClick={() => void handlePause(props.task.id)} class="bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border-amber-500/20" title="Pause Download" icon={Icons.pause("w-3.5 h-3.5")} />
      </Show>
      <Show when={canResumeDownload(props.task.status)}>
        <TaskIconButton onClick={() => void handleResume(props.task.id)} class="bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border-emerald-500/20" title="Resume / Start Download" icon={Icons.play("w-3.5 h-3.5")} />
      </Show>
      <TaskIconButton onClick={() => openDeleteModal(props.task)} class="bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border-rose-500/20" title="Delete Task (Options)" icon={Icons.trash("w-3.5 h-3.5")} />
    </div>
  );
}
