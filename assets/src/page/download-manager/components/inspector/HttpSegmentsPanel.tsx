import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes } from "../../helpers";

export interface SegmentInfo {
  id?: string;
  index: number;
  startOffset?: number;
  endOffset?: number;
  currentOffset?: number;
  completed?: boolean;
  retryCount?: number;
  downloaded?: number;
  total?: number;
  speed?: number;
}

interface HttpSegmentsPanelProps {
  segments: SegmentInfo[];
  connections?: number;
  status: string;
}

/**
 * Renders the HTTP multi-segment worker progress visualizer in the Task Inspector.
 */
export function HttpSegmentsPanel(props: HttpSegmentsPanelProps): JSX.Element {
  return (
    <div class="space-y-3">
      <div class="flex items-center justify-between text-xs font-semibold">
        <span class="text-slate-400 flex items-center gap-1.5">
          <span class="inline-flex">{Icons.zap("w-3.5 h-3.5")}</span>
          <span>Parallel Segments</span>
          <span class="px-1.5 py-0.2 rounded text-[9px] font-mono bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            {props.connections || 8}x Multi-Split
          </span>
        </span>
        <span class="text-slate-500 font-mono text-[10px]">
          {props.segments.length > 0 ? `${props.segments.length} active workers` : "Auto-Split"}
        </span>
      </div>

      <div class="bg-slate-950/60 border border-slate-800/80 p-3 rounded-2xl space-y-2.5 shadow-inner">
        <Show
          when={props.segments.length > 0}
          fallback={
            <div class="text-[11px] text-slate-500 text-center py-2 font-mono">
              {props.status === "DOWNLOADING"
                ? "Connecting workers to remote HTTP byte-ranges..."
                : "Paused / Inactive"}
            </div>
          }
        >
          <For each={props.segments}>
            {(seg) => {
              const segMetrics = () => {
                const hasOffsets =
                  typeof seg.startOffset === "number" &&
                  typeof seg.endOffset === "number" &&
                  seg.endOffset >= seg.startOffset &&
                  seg.endOffset > 0;
                const total =
                  typeof seg.total === "number" && seg.total > 0
                    ? seg.total
                    : hasOffsets
                      ? seg.endOffset! - seg.startOffset! + 1
                      : 0;
                const rawDownloaded =
                  typeof seg.downloaded === "number"
                    ? seg.downloaded
                    : seg.completed
                      ? total
                      : hasOffsets
                        ? (seg.currentOffset ?? seg.startOffset!) - seg.startOffset!
                        : 0;
                const downloaded =
                  total > 0
                    ? Math.min(total, Math.max(0, rawDownloaded))
                    : Math.max(0, rawDownloaded);
                const progress = seg.completed
                  ? 100
                  : total > 0
                    ? Math.min(100, (downloaded / total) * 100)
                    : 0;
                return { total, downloaded, progress };
              };
              return (
                <div class="space-y-0.5">
                  <div class="flex justify-between items-center gap-2 text-[9px] font-mono text-slate-400">
                    <span class="text-slate-300 font-bold flex items-center gap-1">
                      <span>Worker #{seg.index + 1}</span>
                      <Show when={(seg.retryCount || 0) > 0}>
                        <span class="text-amber-400">(retry {seg.retryCount})</span>
                      </Show>
                    </span>
                    <span class="text-cyan-400">
                      {formatBytes(segMetrics().downloaded)} /{" "}
                      {segMetrics().total > 0 ? formatBytes(segMetrics().total) : "—"}
                    </span>
                    <span
                      class={
                        seg.completed
                          ? "text-emerald-400 font-bold"
                          : "text-slate-300 font-bold"
                      }
                    >
                      {segMetrics().progress.toFixed(1)}%
                    </span>
                  </div>
                  <div class="h-1 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                    <div
                      class={`h-full rounded-full transition-all duration-300 ${
                        seg.completed
                          ? "bg-emerald-500"
                          : "bg-gradient-to-r from-cyan-500 to-indigo-500"
                      }`}
                      style={{ width: `${segMetrics().progress}%` }}
                    />
                  </div>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </div>
  );
}
