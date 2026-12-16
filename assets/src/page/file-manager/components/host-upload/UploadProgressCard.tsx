import type { JSX } from "solid-js";
import { formatBytes } from "../../helpers";

interface UploadProgressCardProps {
  percent?: number;
  uploaded?: number;
  total?: number;
  speed?: number;
}

export function UploadProgressCard(props: UploadProgressCardProps): JSX.Element {
  return (
    <div class="bg-slate-950/60 border border-slate-800 p-4 rounded-xl space-y-2">
      <div class="flex justify-between text-xs font-semibold">
        <span class="text-indigo-400">Uploading...</span>
        <span class="text-slate-300 font-mono">{props.percent?.toFixed(1)}%</span>
      </div>
      <div class="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
        <div
          class="bg-gradient-to-r from-indigo-500 to-purple-500 h-2.5 rounded-full transition-all duration-300"
          style={`width:${props.percent}%`}
        />
      </div>
      <div class="flex justify-between text-[11px] font-mono text-slate-400 pt-1">
        <span>{formatBytes(props.uploaded)} / {formatBytes(props.total)}</span>
        <span>{props.speed ? `${formatBytes(props.speed)}/s` : "--"}</span>
      </div>
    </div>
  );
}
