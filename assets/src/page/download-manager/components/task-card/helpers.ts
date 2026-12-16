import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";
import { contextMenuSignal } from "../../signals";

export function engineBadgeClass(engine: string): string {
  if (engine === "TORRENT") return "bg-purple-500/15 text-purple-300 border border-purple-500/30";
  if (engine === "CLOUD") return "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30";
  return "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30";
}

export function engineBadgeIcon(engine: string): JSX.Element {
  if (engine === "TORRENT") return Icons.magnet("w-3 h-3");
  if (engine === "CLOUD") return Icons.cloud("w-3 h-3");
  return Icons.zap("w-3 h-3");
}

export function engineBadgeLabel(task: DownloadTask): string {
  return task.engine === "CLOUD" ? (task.headers?.["X-Cloud-Host"] || "CLOUD").toUpperCase() : task.engine;
}

export function calcShareRatio(task: DownloadTask): string {
  return (task.downloaded || 0) > 0 ? ((task.uploaded || 0) / (task.downloaded || 1)).toFixed(2) : "0.00";
}

export function openTaskContextMenu(e: MouseEvent, task: DownloadTask) {
  e.preventDefault();
  e.stopPropagation();
  contextMenuSignal.value = {
    x: Math.min(e.clientX, window.innerWidth - 240),
    y: Math.min(e.clientY, window.innerHeight - 340),
    task,
  };
}
