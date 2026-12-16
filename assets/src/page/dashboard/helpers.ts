import { getProviderBadge } from "@/lib/providers";
import type { DashboardStats } from "./types";

export const DEFAULT_DASHBOARD_STATS: DashboardStats = {
  downloads: {
    total: 0,
    downloading: 0,
    queued: 0,
    paused: 0,
    completed: 0,
    failed: 0,
    http_count: 0,
    torrent_count: 0,
    download_speed: 0,
    upload_speed: 0,
    total_downloaded_bytes: 0,
    total_size_bytes: 0,
    recent: [],
  },
  uploads: {
    total: 0,
    auto_total: 0,
    manual_total: 0,
    uploading: 0,
    queued: 0,
    paused: 0,
    completed: 0,
    failed: 0,
    upload_speed: 0,
    total_uploaded_bytes: 0,
    recent: [],
  },
  automotion: {
    config_count: 0,
    active_count: 0,
    disabled_count: 0,
    active_uploads: 0,
    targets: [],
  },
  hosts: {
    total_accounts: 0,
    counts: {},
    providers_count: 0,
    accounts: [],
  },
  storage: {
    local_video_count: 0,
    local_video_bytes: 0,
    disk_free_bytes: 0,
    db_path: "./data/uploaderplus.db",
  },
  config: null,
  timestamp: "",
};

export const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
};

export const formatSpeedBps = (bytesPerSec: number): string => {
  if (!bytesPerSec || bytesPerSec <= 0) return "0 B/s";
  return `${formatBytes(bytesPerSec)}/s`;
};

export const statusBadgeClass = (status?: string): string => {
  const s = (status || "").toUpperCase();
  if (s === "COMPLETED") return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
  if (s === "DOWNLOADING" || s === "UPLOADING" || s === "STARTING" || s === "RESUMING") {
    return "bg-indigo-500/10 text-indigo-400 border-indigo-500/30";
  }
  if (s === "QUEUED") return "bg-sky-500/10 text-sky-400 border-sky-500/30";
  if (s === "PAUSED" || s === "PAUSING" || s === "CANCELLED") {
    return "bg-amber-500/10 text-amber-400 border-amber-500/30";
  }
  if (s === "FAILED") return "bg-rose-500/10 text-rose-400 border-rose-500/30";
  return "bg-slate-500/10 text-slate-400 border-slate-500/30";
};

export const hostBadgeMeta = (host?: string): { cls: string; short: string; label: string } => {
  const b = getProviderBadge(host);
  return { cls: b.cls, short: b.short, label: b.label };
};
