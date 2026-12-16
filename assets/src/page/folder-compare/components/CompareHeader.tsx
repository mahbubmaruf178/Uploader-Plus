import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

interface CompareHeaderProps {
  lockstep: boolean;
  onToggleLockstep: () => void;
  onSwapPanes: () => void;
  onCompareNow: () => void;
}

export function CompareHeader(props: CompareHeaderProps): JSX.Element {
  return (
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-800">
      <div>
        <div class="flex items-center gap-2.5">
          <span class="inline-flex text-indigo-400">{Icons.compare("w-6 h-6")}</span>
          <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Visual Folder Compare &amp; File Manager
          </h1>
        </div>
        <p class="text-xs sm:text-sm text-slate-400 mt-1">
          Compare Local &amp; Cloud folders side by side, spot differences visually, and copy or
          sync files with skip-if-exists protection.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => props.onToggleLockstep()}
          class={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
            props.lockstep
              ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/40"
              : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
          }`}
          title="When enabled, clicking a shared folder opens it in BOTH Left and Right panes at once"
        >
          <span>{props.lockstep ? "🔗" : "⛓️‍💥"}</span>
          <span>Lockstep Nav: {props.lockstep ? "ON" : "OFF"}</span>
        </button>

        <button
          type="button"
          onClick={() => props.onSwapPanes()}
          class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
          title="Swap Left and Right Panes"
        >
          ⇄ Swap Panes
        </button>

        <button
          type="button"
          onClick={() => props.onCompareNow()}
          class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <span>{Icons.refresh("w-3.5 h-3.5")}</span>
          <span>Compare Now</span>
        </button>
      </div>
    </div>
  );
}
