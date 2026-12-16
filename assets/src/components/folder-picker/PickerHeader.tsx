import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

export function PickerHeader(props: { title?: string; onClose: () => void }): JSX.Element {
  return (
    <div class="relative px-4 py-3 border-b border-slate-800/90 bg-slate-900/75 rounded-t-2xl flex items-center justify-center">
      <div class="flex items-center gap-2">
        <span class="text-indigo-400">{Icons.folderOpen("w-4 h-4")}</span>
        <h3 class="text-xs font-bold tracking-wide text-slate-100">{props.title || "Select Path"}</h3>
      </div>
      <button
        type="button"
        onClick={() => props.onClose()}
        class="absolute right-3 p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
        title="Close (Esc)"
      >
        {Icons.close("w-3.5 h-3.5")}
      </button>
    </div>
  );
}
