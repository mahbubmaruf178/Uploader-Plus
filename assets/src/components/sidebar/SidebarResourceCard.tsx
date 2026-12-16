import type { JSX } from "solid-js";
import { telemetrySignal } from "@/lib/telemetry";
import { formatBytes } from "./useSidebarState";
import { clampStatPercent, getDiskBarColor, getStatBarColor } from "./statsHelpers";

function SystemInfoHeader(): JSX.Element {
  return (
    <div class="flex items-center justify-between text-[10.5px]">
      <span class="flex items-center gap-1.5 text-slate-300 font-semibold">
        <svg class="w-3.5 h-3.5 text-indigo-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M9 3v2m6-2v2M9 19v2m6-2v2M3 9h2m-2 6h2m14-12h2m-2 6h2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"
          />
        </svg>
        <span>System Info</span>
      </span>
    </div>
  );
}

function ResourceUsageMeter(props: {
  label: string;
  value: number;
  textClass: string;
  barClass: string;
}): JSX.Element {
  return (
    <div class="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800/60 space-y-1">
      <div class="flex items-center justify-between text-[9px]">
        <span class="text-slate-400 font-medium">{props.label}</span>
        <span class={`font-mono font-bold ${props.textClass}`}>{(props.value || 0).toFixed(1)}%</span>
      </div>
      <div class="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
        <div
          class={`h-full rounded-full transition-all duration-500 ${props.barClass}`}
          style={{ width: `${clampStatPercent(props.value)}%` }}
        />
      </div>
    </div>
  );
}

function DiskUsageBox(): JSX.Element {
  const t = () => telemetrySignal.value;
  return (
    <div class="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800/60 space-y-1.5">
      <div class="flex items-center justify-between text-[9.5px]">
        <span class="text-slate-400 font-medium flex items-center gap-1">
          <svg class="w-2.5 h-2.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 7v10c0 2 1.5 3 3.5 3h9c2 0 3.5-1 3.5-3V7c0-2-1.5-3-3.5-3h-9C5.5 4 4 5 4 7z" />
          </svg>
          <span>Disk</span>
        </span>
        <span class="font-mono text-emerald-400 font-bold text-[9px]">{formatBytes(t().diskFreeBytes)} free</span>
      </div>
      <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden p-px">
        <div class={`h-full rounded-full transition-all duration-500 ${getDiskBarColor(t().diskUsedPercent)}`} style={{ width: `${clampStatPercent(t().diskUsedPercent)}%` }} />
      </div>
      <div class="flex items-center justify-between text-[8.5px] text-slate-500 font-mono">
        <span>{t().diskUsedPercent > 0 ? t().diskUsedPercent.toFixed(1) : 0}% used</span>
        <span>{t().diskTotalBytes > 0 ? formatBytes(t().diskTotalBytes) : "Drive"}</span>
      </div>
    </div>
  );
}

export function SidebarResourceCard(): JSX.Element {
  const t = () => telemetrySignal.value;
  const cardTitle = () =>
    t().downloadDir ? `Downloads Directory: ${t().downloadDir}` : "System Resources";

  return (
    <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800/80 space-y-2 shadow-xs" title={cardTitle()}>
      <SystemInfoHeader />
      <div class="grid grid-cols-2 gap-1.5 text-[10px]">
        <ResourceUsageMeter label="CPU" value={t().cpuPercent} textClass="text-sky-400" barClass={getStatBarColor(t().cpuPercent, 65, "bg-sky-400")} />
        <ResourceUsageMeter label="RAM" value={t().ramUsedPercent} textClass="text-purple-400" barClass={getStatBarColor(t().ramUsedPercent, 70, "bg-purple-400")} />
      </div>
      <DiskUsageBox />
    </div>
  );
}
