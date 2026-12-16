import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { isDirtySignal } from "../../signals";

export function HeaderTitle(): JSX.Element {
  return (
    <div>
      <div class="flex items-center gap-2.5">
        <span class="text-slate-300 flex items-center">{Icons.settings("w-6 h-6")}</span>
        <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">
          System Settings &amp; Engines
        </h1>
        <Show when={isDirtySignal.value}>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/15 text-amber-300 border border-amber-500/30 animate-pulse flex items-center gap-1">
            <span>●</span>
            <span>Unsaved Changes</span>
          </span>
        </Show>
      </div>
      <p class="text-xs sm:text-sm text-slate-400 mt-1">
        Configure HTTP multi-segment downloader, BitTorrent engine, bandwidth throttles, and storage paths.
      </p>
    </div>
  );
}
