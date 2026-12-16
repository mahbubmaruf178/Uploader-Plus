import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { actions, fileStore } from "../../signals";

function getToastClass(type: string): string {
  if (type === "success") return "bg-emerald-950/90 text-emerald-300 border-emerald-500/40";
  if (type === "error") return "bg-rose-950/90 text-rose-300 border-rose-500/40";
  if (type === "warning") return "bg-amber-950/90 text-amber-300 border-amber-500/40";
  return "bg-slate-900/90 text-slate-200 border-indigo-500/30";
}

function getToastIcon(type: string): JSX.Element {
  if (type === "success") return Icons.checkCircle("w-4 h-4");
  if (type === "error" || type === "warning") return Icons.alertTriangle("w-4 h-4");
  return Icons.info("w-4 h-4");
}

export function DragDropOverlay(props: { visible: boolean }): JSX.Element {
  const destLabel = () =>
    fileStore.currentPath.value
      ? `Downloads/${fileStore.currentPath.value.replace(/^\/+/, "")}`
      : "Downloads (Root)";

  return (
    <Show when={props.visible}>
      <div class="absolute inset-0 z-50 bg-indigo-950/80 backdrop-blur-md border-4 border-dashed border-indigo-500 flex flex-col items-center justify-center p-6 pointer-events-none animate-fadeIn">
        <div class="w-20 h-20 rounded-3xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 mb-4 animate-bounce">
          {Icons.cloudUpload("w-10 h-10")}
        </div>
        <h3 class="text-xl font-bold text-white mb-1">Drop files here to upload</h3>
        <p class="text-sm text-indigo-300 font-mono">Destination: {destLabel()}</p>
      </div>
    </Show>
  );
}

export function FileManagerToast(): JSX.Element {
  return (
    <Show when={fileStore.toast.value}>
      {(toast) => (
        <div class="fixed top-5 right-5 z-50 animate-slideDown select-none">
          <div
            class={`px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-semibold border ${getToastClass(toast().type)}`}
          >
            <span class="inline-flex">{getToastIcon(toast().type)}</span>
            <span>{toast().message}</span>
          </div>
        </div>
      )}
    </Show>
  );
}

export function ListErrorBanner(): JSX.Element {
  return (
    <Show when={fileStore.listError.value}>
      {(errMsg) => (
        <div class="mt-4 mb-2 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-3">
          <div class="flex items-center gap-2 min-w-0">
            {Icons.alertTriangle("w-4 h-4 shrink-0 text-rose-400")}
            <span class="truncate">{errMsg()}</span>
          </div>
          <button
            type="button"
            onClick={() => void actions.fetchList()}
            class="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-semibold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
    </Show>
  );
}
