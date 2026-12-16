import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { closeExportModal } from "../../signals";

export function ExportModalHeader(): JSX.Element {
  return (
    <div class="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
      <div class="flex items-center gap-2.5">
        <div class="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold">
          {Icons.upload("w-4 h-4")}
        </div>
        <div>
          <h3 class="text-base sm:text-lg font-bold text-white">Export Host Configuration</h3>
          <p class="text-[11px] text-slate-400">
            Export configured cloud &amp; video host credentials to JSON
          </p>
        </div>
      </div>
      <button
        onClick={closeExportModal}
        class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/60 transition-colors"
      >
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}
