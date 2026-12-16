import { Show, type JSX } from "solid-js";
import { formatBytes } from "../helpers";
import type { DashboardStats, StatusTile } from "../types";
import { StatusBreakdownTiles } from "./StatusBreakdownTiles";

interface DownloadsBreakdownCardProps {
  downloads: DashboardStats["downloads"];
  storage: DashboardStats["storage"];
  onOpenDownloader: () => void;
}

export function DownloadsBreakdownCard(props: DownloadsBreakdownCardProps): JSX.Element {
  const tiles = (): StatusTile[] => [
    {
      label: "All",
      value: props.downloads.total || 0,
      boxClass: "bg-slate-900/80 border border-slate-800",
      labelClass: "text-slate-400",
      valueClass: "text-white",
    },
    {
      label: "Active",
      value: props.downloads.downloading || 0,
      boxClass: "bg-indigo-500/5 border border-indigo-500/20",
      labelClass: "text-indigo-300",
      valueClass: "text-indigo-400",
    },
    {
      label: "Queued",
      value: props.downloads.queued || 0,
      boxClass: "bg-sky-500/5 border border-sky-500/20",
      labelClass: "text-sky-300",
      valueClass: "text-sky-400",
    },
    {
      label: "Paused",
      value: props.downloads.paused || 0,
      boxClass: "bg-amber-500/5 border border-amber-500/20",
      labelClass: "text-amber-300",
      valueClass: "text-amber-400",
    },
    {
      label: "Done",
      value: props.downloads.completed || 0,
      boxClass: "bg-emerald-500/5 border border-emerald-500/20",
      labelClass: "text-emerald-300",
      valueClass: "text-emerald-400",
    },
    {
      label: "Failed",
      value: props.downloads.failed || 0,
      boxClass: "bg-rose-500/5 border border-rose-500/20",
      labelClass: "text-rose-300",
      valueClass: "text-rose-400",
    },
  ];

  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-base font-bold text-white flex items-center gap-2">
            <span>⬇️ Downloader Status Breakdown</span>
          </h2>
          <p class="text-xs text-slate-400">All download states persisted in SQLite</p>
        </div>
        <button
          type="button"
          onClick={() => props.onOpenDownloader()}
          class="text-xs font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
        >
          Open Downloader →
        </button>
      </div>

      <StatusBreakdownTiles tiles={tiles()} />

      <div class="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60">
        <span>
          Total Payload Size:{" "}
          <strong class="text-slate-200 font-mono">
            {formatBytes(props.downloads.total_size_bytes || 0)}
          </strong>
        </span>
        <span>
          Local Media Files:{" "}
          <strong class="text-emerald-400 font-mono">
            {props.storage.local_video_count || 0} ({formatBytes(props.storage.local_video_bytes || 0)})
          </strong>
        </span>
        <Show when={(props.storage.disk_free_bytes || 0) > 0}>
          <span>
            Disk Free:{" "}
            <strong class="text-sky-400 font-mono">{formatBytes(props.storage.disk_free_bytes)}</strong>
          </span>
        </Show>
      </div>
    </div>
  );
}
