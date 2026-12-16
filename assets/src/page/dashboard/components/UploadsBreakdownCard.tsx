import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DashboardStats, StatusTile } from "../types";
import { StatusBreakdownTiles } from "./StatusBreakdownTiles";

interface UploadsBreakdownCardProps {
  uploads: DashboardStats["uploads"];
  automotion: DashboardStats["automotion"];
  totalAccounts: number;
  onOpenUploader: () => void;
}

export function UploadsBreakdownCard(props: UploadsBreakdownCardProps): JSX.Element {
  const tiles = (): StatusTile[] => [
    {
      label: "All",
      value: props.uploads.total || 0,
      boxClass: "bg-slate-900/80 border border-slate-800",
      labelClass: "text-slate-400",
      valueClass: "text-white",
    },
    {
      label: "Uploading",
      value: props.uploads.uploading || 0,
      boxClass: "bg-indigo-500/5 border border-indigo-500/20",
      labelClass: "text-indigo-300",
      valueClass: "text-indigo-400",
    },
    {
      label: "Queued",
      value: props.uploads.queued || 0,
      boxClass: "bg-sky-500/5 border border-sky-500/20",
      labelClass: "text-sky-300",
      valueClass: "text-sky-400",
    },
    {
      label: "Paused",
      value: props.uploads.paused || 0,
      boxClass: "bg-amber-500/5 border border-amber-500/20",
      labelClass: "text-amber-300",
      valueClass: "text-amber-400",
    },
    {
      label: "Completed",
      value: props.uploads.completed || 0,
      boxClass: "bg-emerald-500/5 border border-emerald-500/20",
      labelClass: "text-emerald-300",
      valueClass: "text-emerald-400",
    },
    {
      label: "Failed",
      value: props.uploads.failed || 0,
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
            <span class="text-sky-400 flex items-center">{Icons.cloud("w-5 h-5")}</span>
            <span>Uploader &amp; AutoMotion Breakdown</span>
          </h2>
          <p class="text-xs text-slate-400">
            AutoMotion &amp; Manual Host uploads persisted in SQLite
          </p>
        </div>
        <button
          type="button"
          onClick={() => props.onOpenUploader()}
          class="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
        >
          Open Uploader →
        </button>
      </div>

      <StatusBreakdownTiles tiles={tiles()} />

      <div class="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60">
        <span>
          AutoMotion Configs:{" "}
          <strong class="text-white font-mono">{props.automotion.config_count || 0}</strong>
        </span>
        <span>
          Active AutoMotion Rules:{" "}
          <strong class="text-emerald-400 font-mono">{props.automotion.active_count || 0}</strong>
        </span>
        <span>
          Configured Host Accounts:{" "}
          <strong class="text-purple-400 font-mono">{props.totalAccounts}</strong>
        </span>
      </div>
    </div>
  );
}
