// Helper utilities and styling metadata for Notifications & Logs
import { Icons, type IconFn } from "@/components/Icons";
import type { NotificationItem } from "@/types/app";

export interface NotificationTab {
  id: string;
  label: string;
  icon: IconFn;
}

export interface LogLevelOption {
  id: string;
  label: string;
  color: string;
  badge: string;
}

export interface FriendlyTag {
  label: string;
  class: string;
}

export interface FriendlyAction {
  label: string;
  url?: string;
  href?: string;
}

export interface FriendlyNotification {
  category: string;
  badgeLabel: string;
  badgeClass: string;
  icon: IconFn;
  iconBg: string;
  title: string;
  description: string;
  filename: string;
  size: string;
  host: string;
  savedPath: string;
  tags: FriendlyTag[];
  relativeTime: string;
  action: FriendlyAction | null;
  url: string;
}

export interface NotificationMeta {
  category: string;
  label: string;
  icon: IconFn;
  badge: string;
  indicator?: string;
}

export interface LevelMeta {
  id: string;
  label: string;
  icon: IconFn;
  badge: string;
  toastBg: string;
  indicator: string;
}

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

export const formatRelativeTime = (isoString: string | number | null | undefined): string => {
  if (!isoString) return "";
  try {
    const time = new Date(isoString).getTime();
    if (isNaN(time)) return String(isoString);
    const now = Date.now();
    const diffSec = Math.floor((now - time) / 1000);

    if (diffSec < 45) return "Just now";
    if (diffSec < 90) return "1m ago";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 7200) return "1h ago";
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 172800) return "Yesterday";
    return new Date(isoString).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch (_) {
    return String(isoString);
  }
};

export const formatBytesSize = (bytes: number | string | null | undefined): string => {
  const num = Number(bytes);
  if (!num || num <= 0 || Number.isNaN(num)) return "";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / 1024 / 1024).toFixed(1)} MB`;
  return `${(num / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

interface StructuredEventStyle {
  badgeLabel: string;
  badgeClass: string;
  icon: IconFn;
  iconBg: string;
}

const STRUCTURED_EVENT_STYLES: Record<string, StructuredEventStyle> = {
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

/**
 * Maps a structured Notification EventBus item (or falls back to raw log parsing)
 * into user-friendly card metadata with titles, descriptions, tags, and action links.
 */
export const parseFriendlyNotification = (
  entry: NotificationItem | null | undefined
): FriendlyNotification | null => {
  if (!entry) return null;
  const relTime = formatRelativeTime(entry.timestamp);

  // Fast path: Dedicated Notification EventBus structured payload
  if (entry.type && entry.category) {
    const style = STRUCTURED_EVENT_STYLES[entry.type] || {
      badgeLabel: String(entry.type).replace(/\./g, " ").toUpperCase(),
      badgeClass:
        entry.severity === "error"
          ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
          : entry.severity === "success"
            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
            : entry.severity === "warn"
              ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
              : "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30",
      icon: entry.severity === "error" ? Icons.alert : Icons.bell,
      iconBg:
        entry.severity === "error"
          ? "bg-rose-500/10 border-rose-500/25 text-rose-400"
          : "bg-indigo-500/10 border-indigo-500/25 text-indigo-400",
    };

    const sizeStr = formatBytesSize(entry.file_size);
    const tags: FriendlyTag[] = [];
    if (entry.host) {
      tags.push({
        label: entry.host,
        class: "text-indigo-300 bg-indigo-500/10 border border-indigo-500/25",
      });
    }
    if (sizeStr) {
      tags.push({
        label: sizeStr,
        class: "text-slate-300 bg-slate-800/80 border border-slate-700/60",
      });
    }

    let action: FriendlyAction | null = null;
    if (entry.url) {
      action = { label: entry.action_label || "Watch Link", url: entry.url };
    } else if (entry.action_href) {
      action = { label: entry.action_label || "Open", href: entry.action_href };
    }

    return {
      category: String(entry.category).toUpperCase(),
      badgeLabel: style.badgeLabel,
      badgeClass: style.badgeClass,
      icon: style.icon,
      iconBg: style.iconBg,
      title: entry.title || entry.file_name || style.badgeLabel,
      description: entry.message || "",
      filename: entry.file_name || "",
      size: sizeStr,
      host: entry.host || "System",
      savedPath: entry.saved_path || "",
      tags,
      relativeTime: relTime,
      action,
      url: entry.url || "",
    };
  }

  const rawMsg = entry.message || "";
  const level = (entry.level || "INFO").toUpperCase();
  const lowerMsg = rawMsg.toLowerCase();

  // Helper to extract clean filename
  const extractFilename = (text: string): string => {
    // 1. If message has path: ..., grab path
    const pathMatch = text.match(/path:\s*([^)]+)/i);
    let candidate = pathMatch ? pathMatch[1].trim() : text;

    // 2. If message has "for <filename>"
    const forMatch = text.match(/(?:for|uploading)\s+([^:([\n\r]+)/i);
    if (!pathMatch && forMatch) {
      candidate = forMatch[1].trim();
    }

    // 3. Strip quotes, size annotations, and bracket tags
    candidate = candidate
      .replace(/["']/g, "")
      .replace(/\(size:.*?\)/gi, "")
      .replace(/\[.*?\]/g, "")
      .trim();

    // 4. Split on path separators
    const parts = candidate.split(/[\\/]/);
    let name = parts[parts.length - 1] || candidate;

    // 5. Clean up any leftover URLs or query strings
    name = name.replace(/^https?:\/\/[^/]+\//, "");
    name = name.replace(/\?.*$/, "");
    name = name.trim();

    if (name.length > 80) {
      name = name.slice(0, 77) + "...";
    }
    return name;
  };

  // Helper to extract bytes size
  const extractSize = (text: string): string => {
    const sizeMatch = text.match(/size:\s*([\d.]+)\s*(mb|gb|kb|bytes|b)?/i);
    if (!sizeMatch) return "";
    const num = parseFloat(sizeMatch[1]);
    const unit = (sizeMatch[2] || "B").toUpperCase();
    if (unit === "MB") return `${num.toFixed(1)} MB`;
    if (unit === "GB") return `${num.toFixed(2)} GB`;
    if (unit === "KB") return `${num.toFixed(0)} KB`;
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    if (num < 1024 * 1024 * 1024) return `${(num / 1024 / 1024).toFixed(1)} MB`;
    return `${(num / 1024 / 1024 / 1024).toFixed(2)} GB`;
  };

  // Helper to extract URLs
  const extractUrl = (text: string): string => {
    const urlMatch = text.match(/https?:\/\/[^\s"',}\]]+/i);
    return urlMatch ? urlMatch[0] : "";
  };

  const cleanNoUploader = lowerMsg.replace(/uploaderplus/gi, "").replace(/uploader-plus/gi, "");

  // 1. Download Completions
  if (
    cleanNoUploader.includes("single file download completed") ||
    cleanNoUploader.includes("torrent download completed") ||
    cleanNoUploader.includes("completed download") ||
    cleanNoUploader.includes("finished download") ||
    (cleanNoUploader.includes("download") && cleanNoUploader.includes("completed"))
  ) {
    let filename = "";
    const nameMatch =
      rawMsg.match(/completed:\s*([^(]+?)(?:\s*\(|$)/i) ||
      rawMsg.match(/(?:completed|finished)\s+download(?:\s+for)?:\s*([^(]+?)(?:\s*\(|$)/i);
    if (nameMatch && nameMatch[1]) {
      filename = nameMatch[1].trim();
    } else {
      const targetMatch = rawMsg.match(/target:\s*([^\s]+)/i);
      filename = targetMatch ? targetMatch[1].trim() : extractFilename(rawMsg);
    }
    const sizeStr = extractSize(rawMsg);
    const tags: FriendlyTag[] = [
      { label: "Download", class: "text-indigo-400 bg-indigo-500/10 border border-indigo-500/25" },
    ];
    if (sizeStr) {
      tags.push({ label: sizeStr, class: "text-slate-300 bg-slate-800/80 border border-slate-700/60" });
    }

    const pathMatch = rawMsg.match(/path:\s*([^)]+)/i);
    const diskPath = pathMatch ? pathMatch[1].trim() : "";

    return {
      category: "DOWNLOAD",
      badgeLabel: "DOWNLOAD COMPLETE",
      badgeClass: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
      icon: Icons.download,
      iconBg: "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
      title: filename || "Download Completed",
      description: sizeStr
        ? `Finished downloading file (${sizeStr}). Saved in your downloads folder.`
        : `Finished downloading file. Saved in your downloads folder.`,
      filename: filename || "Download File",
      size: sizeStr,
      host: "Download Manager",
      savedPath: diskPath,
      tags,
      relativeTime: relTime,
      action: { label: "View in Files", href: "/files" },
      url: "",
    };
  }

  // 2. Upload Success / Completions
  if (
    (cleanNoUploader.includes("upload") &&
      (cleanNoUploader.includes("complete") ||
        cleanNoUploader.includes("finished") ||
        cleanNoUploader.includes("successfully uploaded"))) ||
    cleanNoUploader.includes("successfully uploaded")
  ) {
    let hostName = "Cloud Host";
    const hosts = [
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
    for (const h of hosts) {
      if (cleanNoUploader.includes(h)) {
        hostName = h.charAt(0).toUpperCase() + h.slice(1);
        break;
      }
    }

    const foundUrl = extractUrl(rawMsg);
    let filename = "";
    const uploadedMatch = rawMsg.match(/uploaded\s+([^\s]+)\s+to/i);
    if (uploadedMatch) {
      filename = uploadedMatch[1].trim();
    } else {
      filename = extractFilename(rawMsg);
    }
    if (!filename || filename === "OK" || filename.includes("{") || filename.startsWith("http")) {
      filename = `${hostName} Upload Finished`;
    }

    const sizeStr = extractSize(rawMsg);
    const tags: FriendlyTag[] = [
      { label: hostName, class: "text-sky-400 bg-sky-500/10 border border-sky-500/25" },
    ];
    if (sizeStr) {
      tags.push({ label: sizeStr, class: "text-slate-300 bg-slate-800/80 border border-slate-700/60" });
    }

    return {
      category: "UPLOAD",
      badgeLabel: "UPLOAD SUCCESS",
      badgeClass: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
      icon: Icons.check,
      iconBg: "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
      title: filename,
      description: foundUrl
        ? `Successfully uploaded to ${hostName}. Video watch link is ready.`
        : `Successfully uploaded to ${hostName}.`,
      filename,
      size: sizeStr,
      host: hostName,
      savedPath: "",
      tags,
      relativeTime: relTime,
      action: foundUrl ? { label: "Watch Link", url: foundUrl } : { label: "Upload Manager", href: "/uploder" },
      url: foundUrl,
    };
  }

  // 3. Download Paused
  if (
    cleanNoUploader.includes("paused download") ||
    cleanNoUploader.includes("download paused") ||
    (cleanNoUploader.includes("download") && cleanNoUploader.includes("paused"))
  ) {
    let filename = extractFilename(rawMsg);
    if (!filename || filename.toLowerCase().includes("paused download")) {
      const match = rawMsg.match(/paused download for\s+([^([\n\r]+)/i);
      filename = match ? match[1].trim() : "Download Task";
    }

    return {
      category: "DOWNLOAD",
      badgeLabel: "DOWNLOAD PAUSED",
      badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
      icon: Icons.pause,
      iconBg: "bg-amber-500/10 border-amber-500/25 text-amber-400",
      title: filename,
      description: "Download has been paused. You can resume it anytime in Download Manager.",
      filename,
      size: "",
      host: "Download Engine",
      savedPath: "",
      tags: [{ label: "Paused", class: "text-amber-400 bg-amber-500/10 border border-amber-500/25" }],
      relativeTime: relTime,
      action: { label: "Download Manager", href: "/downloads" },
      url: "",
    };
  }

  // 4. Upload Paused
  if (
    cleanNoUploader.includes("paused upload") ||
    cleanNoUploader.includes("upload paused") ||
    cleanNoUploader.includes("upload cancelled") ||
    (cleanNoUploader.includes("upload") && (cleanNoUploader.includes("paused") || cleanNoUploader.includes("cancelled")))
  ) {
    let hostName = "Host";
    const hosts = [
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
    for (const h of hosts) {
      if (cleanNoUploader.includes(h)) {
        hostName = h.charAt(0).toUpperCase() + h.slice(1);
        break;
      }
    }

    let filename = extractFilename(rawMsg);
    if (!filename || filename.toLowerCase().includes("paused upload")) {
      const match = rawMsg.match(/paused upload for\s+([^([\n\r]+)/i);
      filename = match ? match[1].trim() : `${hostName} Upload`;
    }

    return {
      category: "UPLOAD",
      badgeLabel: "UPLOAD PAUSED",
      badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
      icon: Icons.pause,
      iconBg: "bg-amber-500/10 border-amber-500/25 text-amber-400",
      title: filename,
      description: `Upload to ${hostName} was paused. You can resume it in Upload Manager.`,
      filename,
      size: "",
      host: hostName,
      savedPath: "",
      tags: [{ label: "Paused", class: "text-amber-400 bg-amber-500/10 border border-amber-500/25" }],
      relativeTime: relTime,
      action: { label: "Upload Manager", href: "/uploder" },
      url: "",
    };
  }

  // 5. Download Started & Resumed
  if (
    cleanNoUploader.includes("started download") ||
    cleanNoUploader.includes("download started") ||
    cleanNoUploader.includes("starting download") ||
    cleanNoUploader.includes("resumed download") ||
    cleanNoUploader.includes("download resumed") ||
    (cleanNoUploader.includes("download") && (cleanNoUploader.includes("started") || cleanNoUploader.includes("resumed")))
  ) {
    let filename = extractFilename(rawMsg);
    if (!filename || filename.toLowerCase().includes("started download")) {
      const match = rawMsg.match(/(?:started|resumed) download for\s+([^([\n\r]+)/i);
      filename = match ? match[1].trim() : "Download Task";
    }

    const isResume = cleanNoUploader.includes("resume");
    const sizeStr = extractSize(rawMsg);
    const tags: FriendlyTag[] = [
      { label: isResume ? "Resumed" : "Downloading", class: "text-sky-400 bg-sky-500/10 border border-sky-500/25" },
    ];
    if (sizeStr) tags.push({ label: sizeStr, class: "text-slate-300 bg-slate-800/80 border border-slate-700/60" });

    return {
      category: "DOWNLOAD",
      badgeLabel: isResume ? "DOWNLOAD RESUMED" : "DOWNLOAD STARTED",
      badgeClass: "bg-sky-500/15 text-sky-300 border border-sky-500/30",
      icon: Icons.download,
      iconBg: "bg-sky-500/10 border-sky-500/25 text-sky-400",
      title: filename,
      description: isResume
        ? `Resumed download for ${filename}.`
        : `Started downloading ${filename}.${sizeStr ? ` (${sizeStr})` : ""}`,
      filename,
      size: sizeStr,
      host: "Download Engine",
      savedPath: "",
      tags,
      relativeTime: relTime,
      action: { label: "Download Manager", href: "/downloads" },
      url: "",
    };
  }

  // 6. Upload Started / Dispatched
  if (
    cleanNoUploader.includes("starting upload") ||
    cleanNoUploader.includes("upload started") ||
    cleanNoUploader.includes("started upload") ||
    (cleanNoUploader.includes("upload") && cleanNoUploader.includes("started")) ||
    (cleanNoUploader.includes("automotion") && cleanNoUploader.includes("starting upload"))
  ) {
    let hostName = "Host";
    const hosts = [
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
    for (const h of hosts) {
      if (cleanNoUploader.includes(h)) {
        hostName = h.charAt(0).toUpperCase() + h.slice(1);
        break;
      }
    }

    let filename = "";
    const startMatch = rawMsg.match(/(?:starting|started)\s+upload\s+for\s+([^\s->]+)/i);
    if (startMatch) {
      filename = startMatch[1].trim();
    } else {
      filename = extractFilename(rawMsg);
      if (filename.includes("->")) {
        filename = filename.split("->")[0].trim();
      }
    }
    if (
      !filename ||
      filename.toLowerCase().includes("starting upload") ||
      filename.toLowerCase().includes("started upload")
    ) {
      filename = `Upload to ${hostName}`;
    }

    const sizeStr = extractSize(rawMsg);
    const tags: FriendlyTag[] = [
      { label: hostName, class: "text-indigo-400 bg-indigo-500/10 border border-indigo-500/25" },
    ];
    if (sizeStr) tags.push({ label: sizeStr, class: "text-slate-300 bg-slate-800/80 border border-slate-700/60" });

    return {
      category: "UPLOAD",
      badgeLabel: "UPLOADING",
      badgeClass: "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30",
      icon: Icons.upload,
      iconBg: "bg-indigo-500/10 border-indigo-500/25 text-indigo-400",
      title: filename,
      description: `Dispatched stream upload to ${hostName}${sizeStr ? ` (${sizeStr})` : ""}.`,
      filename,
      size: sizeStr,
      host: hostName,
      savedPath: "",
      tags,
      relativeTime: relTime,
      action: { label: "Upload Manager", href: "/uploder" },
      url: "",
    };
  }

  // 7. Failures & Errors (Download or Upload)
  if (
    level === "ERROR" ||
    level === "ERR" ||
    cleanNoUploader.includes("failed") ||
    cleanNoUploader.includes("failure") ||
    cleanNoUploader.includes("error")
  ) {
    let cleanErr = rawMsg
      .replace(/^.*?\[(?:download|upload|automotion|torrent|host)\]\s*/i, "")
      .replace(/^.*?(?:failed|error)\s*(?:for\s+[^:]+)?:\s*/i, "")
      .trim();

    // If cleanErr still starts with "for <filename>:", clean it
    cleanErr = cleanErr.replace(/^for\s+[^:]+:\s*/i, "").trim();

    if (cleanErr.includes("{") && cleanErr.includes("}")) {
      if (cleanErr.includes('"files": []') || cleanErr.includes('"files": [ ]')) {
        cleanErr = "Host server did not return a file code. Account quota may be full or file already exists.";
      } else {
        cleanErr =
          cleanErr.replace(/\{.*?\}/g, "").trim() || "Remote server rejected request or connection timed out.";
      }
    }

    let hostName = "";
    const hosts = [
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
    for (const h of hosts) {
      if (cleanNoUploader.includes(h)) {
        hostName = h.charAt(0).toUpperCase() + h.slice(1);
        break;
      }
    }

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
        ? { label: "Download Manager", href: "/downloads" }
        : isUpload
          ? { label: "Upload Manager", href: "/uploder" }
          : null,
      url: "",
    };
  }

  // 8. System Service Ready
  if (
    cleanNoUploader.includes("listening at") ||
    cleanNoUploader.includes("http server") ||
    cleanNoUploader.includes("server listening")
  ) {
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
  }

  // 9. Generic Fallback
  return {
    category: "GENERAL",
    badgeLabel: level,
    badgeClass: "bg-slate-800 text-slate-300 border border-slate-700",
    icon: Icons.bell,
    iconBg: "bg-slate-800/80 border-slate-700/60 text-slate-400",
    title: rawMsg.slice(0, 90),
    description: rawMsg,
    filename: "",
    size: "",
    host: "System",
    savedPath: "",
    tags: [],
    relativeTime: relTime,
    action: null,
    url: "",
  };
};

export const getNotificationMeta = (entry: NotificationItem | null | undefined): NotificationMeta => {
  const parsed = parseFriendlyNotification(entry);
  if (!parsed) {
    return {
      category: "GENERAL",
      label: "NOTIFICATION",
      icon: Icons.bell,
      badge: "bg-slate-800 text-slate-300 border-slate-700",
    };
  }
  return {
    category: parsed.category,
    label: parsed.badgeLabel,
    icon: parsed.icon,
    badge: parsed.badgeClass,
    indicator: parsed.badgeClass.includes("emerald")
      ? "bg-emerald-500"
      : parsed.badgeClass.includes("rose")
        ? "bg-rose-500"
        : "bg-indigo-500",
  };
};

export const cleanNotificationMessage = (message: string): string => {
  if (!message) return "";
  return message
    .replace(/^\[AutoMotion\]\s*/i, "")
    .replace(/^\[Torrent\]\s*/i, "")
    .replace(/^\[TorrentManager\]\s*/i, "")
    .replace(/^\[Host\]\s*/i, "");
};

export const getLevelMeta = (level?: string): LevelMeta => {
  const l = (level || "INFO").toUpperCase();
  switch (l) {
    case "ERROR":
    case "ERR":
      return {
        id: "ERROR",
        label: "ERROR",
        icon: Icons.alert,
        badge: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
        toastBg: "bg-[#180F17] border-rose-500/30 text-rose-200",
        indicator: "bg-rose-500",
      };
    case "WARN":
    case "WARNING":
      return {
        id: "WARN",
        label: "WARN",
        icon: Icons.alert,
        badge: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
        toastBg: "bg-[#18140E] border-amber-500/30 text-amber-200",
        indicator: "bg-amber-500",
      };
    case "DEBUG":
      return {
        id: "DEBUG",
        label: "DEBUG",
        icon: Icons.search,
        badge: "bg-slate-800 text-slate-400 border border-slate-700/60",
        toastBg: "bg-[#0E121E] border-slate-700/60 text-slate-300",
        indicator: "bg-slate-500",
      };
    case "INFO":
    default:
      return {
        id: "INFO",
        label: "INFO",
        icon: Icons.info,
        badge: "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30",
        toastBg: "bg-[#0C1523] border-cyan-500/30 text-cyan-200",
        indicator: "bg-cyan-500",
      };
  }
};

export const formatLogTime = (isoString: string | number | null | undefined): string => {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return String(isoString);
    return d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch (_) {
    return String(isoString);
  }
};

export const formatLogDate = (isoString: string | number | null | undefined): string => {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch (_) {
    return "";
  }
};

export const cleanCaller = (caller?: string): string => {
  if (!caller) return "";
  const normalized = caller.replace(/\\/g, "/");
  const idx = normalized.indexOf("uploader-plus/");
  if (idx !== -1) {
    return normalized.substring(idx + "uploader-plus/".length);
  }
  return caller;
};
