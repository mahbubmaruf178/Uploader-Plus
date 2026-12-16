import { Show, createSignal, onCleanup, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { UploadTask } from "@/types/app";
import { canRetryUpload, formatETA, formatSpeed } from "../../helpers";
import { handleCancelUpload, handleDeleteUpload, handleRetryUpload } from "../../signals";
import { isCopyTask } from "./inspectorHelpers";

export function InspectorStatsGrid(props: { task: UploadTask }): JSX.Element {
  const etaText = () =>
    props.task.status === "UPLOADING" && (props.task.eta || 0) > 0
      ? formatETA(props.task.eta)
      : "—";

  return (
    <div class="grid grid-cols-2 gap-3">
      <div class="bg-[#0D1424]/60 border border-slate-800/80 p-3.5 rounded-xl flex flex-col justify-between shadow-sm">
        <span class="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
          {isCopyTask(props.task) ? "Transfer Speed" : "Upload Speed"}
        </span>
        <span class="text-xs font-extrabold text-emerald-400 font-mono mt-1">
          ↑ {formatSpeed(props.task.speed)}
        </span>
      </div>
      <div class="bg-[#0D1424]/60 border border-slate-800/80 p-3.5 rounded-xl flex flex-col justify-between shadow-sm">
        <span class="text-[9px] font-bold text-slate-500 uppercase tracking-wider">ETA</span>
        <span class="text-xs font-extrabold text-indigo-400 font-mono mt-1">{etaText()}</span>
      </div>
    </div>
  );
}

function PauseCancelButton(props: { task: UploadTask }): JSX.Element {
  return (
    <Show when={props.task.status === "UPLOADING" || props.task.status === "QUEUED"}>
      <button
        onClick={() => handleCancelUpload(props.task)}
        class="flex-1 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 text-xs font-bold rounded-xl border border-amber-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
      >
        {Icons.pause("w-3.5 h-3.5")}
        <span>Pause / Cancel</span>
      </button>
    </Show>
  );
}

export function InspectorActionButtons(props: { task: UploadTask }): JSX.Element {
  return (
    <div class="flex flex-wrap gap-2">
      <PauseCancelButton task={props.task} />
      <Show when={canRetryUpload(props.task)}>
        <button
          onClick={() => handleRetryUpload(props.task)}
          class="flex-1 py-2.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 text-xs font-bold rounded-xl border border-indigo-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {Icons.refresh("w-3.5 h-3.5")}
          <span>Retry Upload</span>
        </button>
      </Show>
      <button
        onClick={() => void handleDeleteUpload(props.task)}
        class="px-4 py-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-bold rounded-xl border border-rose-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
      >
        {Icons.trash("w-3.5 h-3.5")}
        <span>Delete</span>
      </button>
    </div>
  );
}

function useCopiedFlag() {
  const [copied, setCopied] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => { if (timer) clearTimeout(timer); });
  const copy = (url?: string) => {
    if (!url) return;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => setCopied(false), 2000);
  };
  return { copied, copy };
}

export function InspectorResultLink(props: { url?: string }): JSX.Element {
  const { copied, copy } = useCopiedFlag();
  return (
    <Show when={props.url}>
      <div class="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-2xl space-y-2">
        <span class="block text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
          Watchable Video Link
        </span>
        <div class="flex items-center gap-2">
          <input type="text" readOnly value={props.url} class="flex-1 bg-slate-950 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-emerald-300 font-mono focus:outline-none" />
          <button onClick={() => copy(props.url)} class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors shrink-0 cursor-pointer inline-flex items-center gap-1">
            <Show when={copied()} fallback="Copy">
              <span class="inline-flex items-center gap-1">{Icons.check("w-3.5 h-3.5")} Copied!</span>
            </Show>
          </button>
        </div>
      </div>
    </Show>
  );
}
