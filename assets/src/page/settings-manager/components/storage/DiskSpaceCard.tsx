import type { JSX } from "solid-js";
import { formatBytes } from "../../helpers";
import { diskInfoSignal } from "../../signals";

function barColorClass(percent: number): string {
  if (percent > 90) return "bg-rose-500 shadow-sm shadow-rose-500/50";
  if (percent > 75) return "bg-amber-500 shadow-sm shadow-amber-500/50";
  return "bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-400";
}

export function DiskSpaceCard(): JSX.Element {
  const freeBytes = () => diskInfoSignal.value?.free_bytes || 0;
  const totalBytes = () => diskInfoSignal.value?.total_bytes || 0;
  const usedPercent = () => (totalBytes() > 0 ? ((totalBytes() - freeBytes()) / totalBytes()) * 100 : 0);

  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="font-bold text-slate-200">Disk Space Capacity</span>
        <span class="text-xs font-mono font-bold text-emerald-400">{formatBytes(freeBytes())} free</span>
      </div>
      <div class="w-full h-2 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
        <div
          class={`h-full rounded-full transition-all duration-700 ${barColorClass(usedPercent())}`}
          style={{ width: `${Math.max(2, Math.min(100, usedPercent()))}%` }}
        />
      </div>
      <div class="flex items-center justify-between text-[10px] text-slate-500 font-mono">
        <span>{usedPercent() > 0 ? usedPercent().toFixed(1) : 0}% used</span>
        <span>Total: {totalBytes() > 0 ? formatBytes(totalBytes()) : "Drive"}</span>
      </div>
    </div>
  );
}
