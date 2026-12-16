import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

export function StorageHeader(): JSX.Element {
  return (
    <div class="flex items-start justify-between pb-4 border-b border-slate-800">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0 text-emerald-400">
          {Icons.folder("w-5 h-5")}
        </div>
        <div>
          <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
            Storage &amp; Directory Paths
          </h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Primary download destination, disk space allocation, and post-transfer cleanup
          </p>
        </div>
      </div>
      <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shrink-0 hidden sm:inline-block">
        Local Storage
      </span>
    </div>
  );
}
