import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

export function LimitsModalHeader(props: { onClose: () => void }): JSX.Element {
  return (
    <div class="flex items-center justify-between pb-2 border-b border-slate-800">
      <h2 class="text-sm font-bold text-white flex items-center gap-2">
        <span class="text-indigo-400 flex items-center">{Icons.settings("w-4 h-4")}</span>
        <span>Global Bandwidth Speed Limiter</span>
      </h2>
      <button onClick={() => props.onClose()} class="text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center">
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}
