export const formatRelativeTime = (isoString: string | number | null | undefined): string => {
  if (!isoString) return "";
  try {
    const time = new Date(isoString).getTime();
    if (isNaN(time)) return String(isoString);
    const diffSec = Math.floor((Date.now() - time) / 1000);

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
  } catch {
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

export const cleanNotificationMessage = (message: string): string => {
  if (!message) return "";
  return message
    .replace(/^\[AutoMotion\]\s*/i, "")
    .replace(/^\[Torrent\]\s*/i, "")
    .replace(/^\[TorrentManager\]\s*/i, "")
    .replace(/^\[Host\]\s*/i, "");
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
  } catch {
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
  } catch {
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
