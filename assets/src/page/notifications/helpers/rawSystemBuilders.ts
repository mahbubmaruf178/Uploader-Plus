import { Icons } from "@/components/Icons";
import { cleanErrorMessage, detectHostName, extractFilename } from "./extractors";
import type { FriendlyNotification, FriendlyTag, RawLogContext } from "./types";

export const tryBuildErrorNotification = (ctx: RawLogContext): FriendlyNotification | null => {
  const { rawMsg, cleanNoUploader, level, relTime } = ctx;
  const matched =
    level === "ERROR" ||
    level === "ERR" ||
    cleanNoUploader.includes("failed") ||
    cleanNoUploader.includes("failure") ||
    cleanNoUploader.includes("error");
  if (!matched) return null;

  const cleanErr = cleanErrorMessage(rawMsg);
  const hostName = detectHostName(cleanNoUploader, "");
  const isDownload = cleanNoUploader.includes("download") || cleanNoUploader.includes("torrent");
  const isUpload = !isDownload && (cleanNoUploader.includes("upload") || hostName !== "");

  let filename = extractFilename(rawMsg);
  if (!filename || filename === cleanErr) {
    const match = rawMsg.match(/(?:failed for|error for)\s+([^:([\n\r]+)/i);
    filename = match ? match[1].trim() : "";
  }

  const tags: FriendlyTag[] = [];
  if (hostName) {
    tags.push({ label: hostName, class: "text-rose-400 bg-rose-500/10 border border-rose-500/25" });
  } else if (isDownload) {
    tags.push({ label: "Download", class: "text-rose-400 bg-rose-500/10 border border-rose-500/25" });
  }

  const title = isDownload
    ? filename
      ? `Download Failed: ${filename}`
      : "Download Failed"
    : hostName
      ? `${hostName} Upload Failed`
      : filename
        ? `Upload Failed: ${filename}`
        : "Upload Failed";

  return {
    category: isDownload ? "DOWNLOAD" : isUpload ? "UPLOAD" : "ERROR",
    badgeLabel: isDownload ? "DOWNLOAD FAILED" : isUpload ? "UPLOAD FAILED" : "SYSTEM ALERT",
    badgeClass: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
    icon: Icons.alert,
    iconBg: "bg-rose-500/10 border-rose-500/25 text-rose-400",
    title,
    description: cleanErr || "Operation failed. Check details for more information.",
    filename: filename || (hostName ? `${hostName} Upload` : "System Task"),
    size: "",
    host: hostName || (isDownload ? "Download Engine" : "Internal System"),
    savedPath: "",
    tags,
    relativeTime: relTime,
    action: isDownload
      ? { label: "Download Manager", href: "/download" }
      : isUpload
        ? { label: "Upload Manager", href: "/uploder" }
        : null,
    url: "",
  };
};

export const tryBuildSystemReady = (ctx: RawLogContext): FriendlyNotification | null => {
  const { cleanNoUploader, relTime } = ctx;
  const matched =
    cleanNoUploader.includes("listening at") ||
    cleanNoUploader.includes("http server") ||
    cleanNoUploader.includes("server listening");
  if (!matched) return null;

  return {
    category: "SYSTEM",
    badgeLabel: "SYSTEM READY",
    badgeClass: "bg-purple-500/15 text-purple-300 border border-purple-500/30",
    icon: Icons.zap,
    iconBg: "bg-purple-500/10 border-purple-500/25 text-purple-400",
    title: "Uploader Plus Online",
    description: "Local web control plane is active and listening on port 8080.",
    filename: "Web Control Plane",
    size: "",
    host: "Localhost",
    savedPath: "",
    tags: [{ label: "Port 8080", class: "text-purple-300 bg-purple-500/10 border border-purple-500/20" }],
    relativeTime: relTime,
    action: null,
    url: "",
  };
};

export const buildFallbackNotification = (ctx: RawLogContext): FriendlyNotification => ({
  category: "GENERAL",
  badgeLabel: ctx.level,
  badgeClass: "bg-slate-800 text-slate-300 border border-slate-700",
  icon: Icons.bell,
  iconBg: "bg-slate-800/80 border-slate-700/60 text-slate-400",
  title: ctx.rawMsg.slice(0, 90),
  description: ctx.rawMsg,
  filename: "",
  size: "",
  host: "System",
  savedPath: "",
  tags: [],
  relativeTime: ctx.relTime,
  action: null,
  url: "",
});
