import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";
import {
  selectedTaskIdSignal,
  contextMenuSignal,
  handlePause,
  handleResume,
  openDeleteModal,
  openRefreshUrlModal,
} from "../signals";
import {
  formatBytes,
  formatSpeed,
  formatETA,
  classifyClientSide,
  isDownloadingStatus,
  canPauseDownload,
  canResumeDownload,
} from "../helpers";
import { StatusBadge } from "./StatusBadge";

export interface TaskCardProps {
  task: DownloadTask;
}

export function TaskCard(props: TaskCardProps): JSX.Element {
  const isSelected = () => selectedTaskIdSignal.value === props.task.id;
  const cat = () => classifyClientSide(props.task);
  const ratio = () =>
    (props.task.downloaded || 0) > 0
      ? ((props.task.uploaded || 0) / (props.task.downloaded || 1)).toFixed(2)
      : "0.00";

  const handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    contextMenuSignal.value = {
      x: Math.min(e.clientX, window.innerWidth - 240),
      y: Math.min(e.clientY, window.innerHeight - 340),
      task: props.task,
    };
  };

  const handleCardClick = () => {
    selectedTaskIdSignal.value = isSelected() ? null : props.task.id;
  };

  const isDownloading = () => isDownloadingStatus(props.task.status);
  const canPause = () => canPauseDownload(props.task.status);
  const canResume = () => canResumeDownload(props.task.status);
  const isCompleted = () => props.task.status === "COMPLETED";

  return (
    <div
      class={`p-3.5 sm:p-4 rounded-xl border transition-all duration-200 cursor-pointer select-none ${
        isSelected()
          ? "bg-indigo-500/10 border-indigo-500/50 shadow-lg shadow-indigo-500/5 ring-1 ring-indigo-500/30"
          : "bg-[#0D1424]/60 border-slate-800/80 hover:border-slate-700 hover:bg-[#0D1424]/90"
      }`}
      onClick={handleCardClick}
      onContextMenu={handleContextMenu}
    >
      <div class="flex items-start justify-between gap-3 sm:gap-4">
        <div class="flex-1 min-w-0">
          {/* Top Row: Engine, Category, Parallel Conns, Title, Status */}
          <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1.5">
            <span
              class={`px-2 py-0.5 rounded text-[9px] font-bold uppercase flex items-center gap-1 ${
                props.task.engine === "TORRENT"
                  ? "bg-purple-500/15 text-purple-300 border border-purple-500/30"
                  : props.task.engine === "CLOUD"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
              }`}
            >
              <span class="inline-flex">
                {props.task.engine === "TORRENT"
                  ? Icons.magnet("w-3 h-3")
                  : props.task.engine === "CLOUD"
                    ? Icons.cloud("w-3 h-3")
                    : Icons.zap("w-3 h-3")}
              </span>
              <span>
                {props.task.engine === "CLOUD"
                  ? (props.task.headers?.["X-Cloud-Host"] || "CLOUD").toUpperCase()
                  : props.task.engine}
              </span>
            </span>

            <span class="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-800/90 text-slate-300 border border-slate-700/70">
              {cat()}
            </span>

            <Show when={(props.task.connections || 0) > 0 && props.task.engine === "HTTP"}>
              <span
                class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-mono inline-flex items-center gap-1"
                title="Parallel Connections + Dynamic Work-Stealing"
              >
                {Icons.zap("w-2.5 h-2.5")}
                <span>{props.task.connections}x</span>
              </span>
            </Show>

            <h3
              class="font-semibold text-slate-200 text-xs truncate max-w-sm sm:max-w-md lg:max-w-xl"
              title={props.task.name}
            >
              {props.task.name}
            </h3>

            <StatusBadge status={props.task.status} />
          </div>

          {/* Secondary Metrics: Sizes, Progress %, Peers/Seeds, Ratio */}
          <div class="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] text-slate-400 font-semibold font-mono">
            <span>
              SIZE: <strong class="text-slate-200">{formatBytes(props.task.downloaded || 0)}</strong> /{" "}
              <strong class="text-slate-200">
                {(props.task.total || props.task.size || 0) > 0
                  ? formatBytes(props.task.total || props.task.size)
                  : props.task.engine === "TORRENT"
                    ? "Resolving metadata..."
                    : "0 Bytes"}
              </strong>
            </span>
            <span>•</span>
            <span>
              PROGRESS:{" "}
              <strong class="text-emerald-400">{((props.task.progress || 0) * 100).toFixed(1)}%</strong>
            </span>
            <Show when={props.task.engine === "TORRENT"}>
              <span>•</span>
              <span class="text-cyan-400">
                PEERS: <strong>{props.task.peersConnected || 0}/{props.task.peersTotal || 0}</strong>{" "}
                (Seeds: {props.task.seeders || 0})
              </span>
              <span>•</span>
              <span class="text-purple-400">
                RATIO: <strong>{ratio()}</strong>
              </span>
            </Show>
          </div>

          {/* Animated Progress Bar */}
          <div class="mt-2.5 h-1.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800/60">
            <div
              class="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${(props.task.progress || 0) * 100}%` }}
            />
          </div>

          {/* Speeds & ETA */}
          <div class="flex flex-wrap items-center gap-3 sm:gap-4 mt-2 text-[10px] text-slate-400 font-semibold font-mono">
            <span class="text-emerald-400 flex items-center gap-1">
              <span>↓</span>
              <span>{formatSpeed(props.task.speedDl || 0)}</span>
            </span>
            <Show when={props.task.engine === "TORRENT"}>
              <span class="text-blue-400 flex items-center gap-1">
                <span>↑</span>
                <span>{formatSpeed(props.task.speedUl || 0)}</span>
              </span>
            </Show>
            <span class="inline-flex items-center gap-1">
              {Icons.clock("w-3 h-3 text-slate-500")}
              <span>
                ETA:{" "}
                {isDownloading() && (props.task.eta || 0) > 0 ? formatETA(props.task.eta) : "—"}
              </span>
            </span>
          </div>

          <Show when={props.task.status === "FAILED" && props.task.error}>
            <div
              class="mt-2 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 font-mono flex items-center gap-1.5 truncate"
              title={props.task.error}
            >
              {Icons.alertTriangle("w-3.5 h-3.5 text-rose-400 shrink-0")}
              <span class="truncate">{props.task.error}</span>
            </div>
          </Show>
        </div>

        {/* Row Quick Action Buttons */}
        <div class="flex items-center gap-1.5 pt-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          <Show when={props.task.engine === "HTTP" && !isCompleted()}>
            <button
              onClick={() => openRefreshUrlModal(props.task)}
              class="p-2 rounded-lg bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 border border-indigo-500/20 transition-colors text-xs cursor-pointer"
              title="Refresh Download Address"
            >
              {Icons.refresh("w-3.5 h-3.5")}
            </button>
          </Show>

          <Show when={canPause()}>
            <button
              onClick={() => void handlePause(props.task.id)}
              class="p-2 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/20 transition-colors text-xs cursor-pointer"
              title="Pause Download"
            >
              {Icons.pause("w-3.5 h-3.5")}
            </button>
          </Show>

          <Show when={canResume()}>
            <button
              onClick={() => void handleResume(props.task.id)}
              class="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/20 transition-colors text-xs cursor-pointer"
              title="Resume / Start Download"
            >
              {Icons.play("w-3.5 h-3.5")}
            </button>
          </Show>

          <button
            onClick={() => openDeleteModal(props.task)}
            class="p-2 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 transition-colors text-xs cursor-pointer"
            title="Delete Task (Options)"
          >
            {Icons.trash("w-3.5 h-3.5")}
          </button>
        </div>
      </div>
    </div>
  );
}
