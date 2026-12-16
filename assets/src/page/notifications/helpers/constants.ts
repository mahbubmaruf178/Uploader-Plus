import { Icons } from "@/components/Icons";
import type { LogLevelOption, NotificationTab, StructuredEventStyle } from "./types";

export const NOTIFICATION_TABS: NotificationTab[] = [
  { id: "ALL", label: "All Notifications", icon: Icons.bell },
  { id: "UPLOADS", label: "Uploads", icon: Icons.upload },
  { id: "DOWNLOADS", label: "Downloads", icon: Icons.download },
  { id: "ERRORS", label: "Errors & Alerts", icon: Icons.alert },
  { id: "RAW_LOGS", label: "Developer Logs", icon: Icons.fileText },
];

export const LOG_LEVELS: LogLevelOption[] = [
  { id: "ALL", label: "All Logs", color: "text-slate-200", badge: "bg-slate-800 text-slate-300 border-slate-700" },
  { id: "ERROR", label: "Errors", color: "text-rose-400", badge: "bg-rose-500/10 text-rose-400 border-rose-500/25" },
  { id: "WARN", label: "Warnings", color: "text-amber-400", badge: "bg-amber-500/10 text-amber-400 border-amber-500/25" },
  { id: "INFO", label: "Info", color: "text-cyan-400", badge: "bg-cyan-500/10 text-cyan-400 border-cyan-500/25" },
  { id: "DEBUG", label: "Debug", color: "text-slate-400", badge: "bg-slate-800/80 text-slate-400 border-slate-700/60" },
];

export const KNOWN_HOSTS: readonly string[] = [
  "streamtape",
  "doodstream",
  "lulustream",
  "terabox",
  "google drive",
  "onedrive",
  "dropbox",
  "mixdrop",
  "pikpak",
  "ftp",
];

export const STRUCTURED_EVENT_STYLES: Record<string, StructuredEventStyle> = {
  "download.started": {
    badgeLabel: "DOWNLOAD STARTED",
    badgeClass: "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30",
    icon: Icons.download,
    iconBg: "bg-indigo-500/10 border-indigo-500/25 text-indigo-400",
  },
  "download.resumed": {
    badgeLabel: "DOWNLOAD RESUMED",
    badgeClass: "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30",
    icon: Icons.play,
    iconBg: "bg-cyan-500/10 border-cyan-500/25 text-cyan-400",
  },
  "download.paused": {
    badgeLabel: "DOWNLOAD PAUSED",
    badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
    icon: Icons.pause,
    iconBg: "bg-amber-500/10 border-amber-500/25 text-amber-400",
  },
  "download.completed": {
    badgeLabel: "DOWNLOAD COMPLETE",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
    icon: Icons.download,
    iconBg: "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
  },
  "download.failed": {
    badgeLabel: "DOWNLOAD FAILED",
    badgeClass: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
    icon: Icons.alert,
    iconBg: "bg-rose-500/10 border-rose-500/25 text-rose-400",
  },
  "upload.started": {
    badgeLabel: "UPLOAD STARTED",
    badgeClass: "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30",
    icon: Icons.upload,
    iconBg: "bg-indigo-500/10 border-indigo-500/25 text-indigo-400",
  },
  "upload.paused": {
    badgeLabel: "UPLOAD PAUSED",
    badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
    icon: Icons.pause,
    iconBg: "bg-amber-500/10 border-amber-500/25 text-amber-400",
  },
  "upload.completed": {
    badgeLabel: "UPLOAD COMPLETE",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
    icon: Icons.checkCircle,
    iconBg: "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
  },
  "upload.failed": {
    badgeLabel: "UPLOAD FAILED",
    badgeClass: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
    icon: Icons.alert,
    iconBg: "bg-rose-500/10 border-rose-500/25 text-rose-400",
  },
  "system.alert": {
    badgeLabel: "SYSTEM ALERT",
    badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
    icon: Icons.bell,
    iconBg: "bg-amber-500/10 border-amber-500/25 text-amber-400",
  },
};
