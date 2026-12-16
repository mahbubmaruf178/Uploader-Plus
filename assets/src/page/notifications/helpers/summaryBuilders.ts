import type { NotificationItem } from "@/types/app";
import {
  buildStructuredTags,
  resolveStructuredAction,
  resolveStructuredStyle,
} from "./actionResolvers";
import { formatBytesSize, formatRelativeTime } from "./formatters";
import {
  tryBuildDownloadCompleted,
  tryBuildDownloadPaused,
  tryBuildDownloadStarted,
} from "./rawDownloadBuilders";
import {
  buildFallbackNotification,
  tryBuildErrorNotification,
  tryBuildSystemReady,
} from "./rawSystemBuilders";
import {
  tryBuildUploadPaused,
  tryBuildUploadStarted,
  tryBuildUploadSuccess,
} from "./rawUploadBuilders";
import type { FriendlyNotification, RawLogContext } from "./types";

const buildStructuredNotification = (
  entry: NotificationItem,
  relTime: string
): FriendlyNotification => {
  const style = resolveStructuredStyle(entry);
  const sizeStr = formatBytesSize(entry.file_size);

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
    tags: buildStructuredTags(entry.host, sizeStr),
    relativeTime: relTime,
    action: resolveStructuredAction(entry),
    url: entry.url || "",
  };
};

const RAW_LOG_BUILDERS = [
  tryBuildDownloadCompleted,
  tryBuildUploadSuccess,
  tryBuildDownloadPaused,
  tryBuildUploadPaused,
  tryBuildDownloadStarted,
  tryBuildUploadStarted,
  tryBuildErrorNotification,
  tryBuildSystemReady,
];

/**
 * Maps a structured Notification EventBus item (or falls back to raw log parsing)
 * into user-friendly card metadata with titles, descriptions, tags, and action links.
 */
export const parseFriendlyNotification = (
  entry: NotificationItem | null | undefined
): FriendlyNotification | null => {
  if (!entry) return null;
  const relTime = formatRelativeTime(entry.timestamp);

  if (entry.type && entry.category) {
    return buildStructuredNotification(entry, relTime);
  }

  const rawMsg = entry.message || "";
  const ctx: RawLogContext = {
    rawMsg,
    cleanNoUploader: rawMsg
      .toLowerCase()
      .replace(/uploaderplus/gi, "")
      .replace(/uploader-plus/gi, ""),
    level: (entry.level || "INFO").toUpperCase(),
    relTime,
  };

  for (const builder of RAW_LOG_BUILDERS) {
    const result = builder(ctx);
    if (result) return result;
  }
  return buildFallbackNotification(ctx);
};
