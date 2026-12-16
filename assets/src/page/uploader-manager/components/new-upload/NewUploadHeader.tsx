import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { errorSignal, uploadModeSignal } from "../../signals";

export function NewUploadHeader(props: { onClose: () => void }): JSX.Element {
  return (
    <div class="flex items-center justify-between pb-3 border-b border-slate-800">
      <h2 class="text-sm font-bold text-white">Start New Cloud Upload</h2>
      <button
        type="button"
        onClick={props.onClose}
        class="text-slate-400 hover:text-white p-1 hover:bg-slate-800 rounded-lg cursor-pointer"
      >
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}

export function UploadModeTabs(): JSX.Element {
  const selectMode = (mode: "local" | "url") => {
    uploadModeSignal.value = mode;
    errorSignal.value = null;
  };
  const tabClass = (active: boolean) =>
    `px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
      active ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
    }`;

  return (
    <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
      <button type="button" onClick={() => selectMode("local")} class={tabClass(uploadModeSignal.value === "local")}>
        Local File
      </button>
      <button
        type="button"
        onClick={() => selectMode("url")}
        class={`${tabClass(uploadModeSignal.value === "url")} flex items-center justify-center gap-1.5`}
      >
        <span>Direct URL Stream</span>
        <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] uppercase">Zero-Disk</span>
      </button>
    </div>
  );
}

export function NewUploadErrorBanner(): JSX.Element {
  return (
    <Show when={errorSignal.value}>
      <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
        {Icons.alertTriangle("w-4 h-4 shrink-0")}
        <span>{errorSignal.value}</span>
      </div>
    </Show>
  );
}
