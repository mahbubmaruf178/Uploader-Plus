import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { getProviderBadge } from "@/lib/providers";
import type { UploadTask } from "@/types/app";

/**
 * Formats a byte quantity into a human-readable size string.
 */
export const formatBytes = (bytes?: number | null): string => {
  if (!bytes || bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

/**
 * Formats remaining upload transfer time into an estimated countdown.
 */
export const formatETA = (seconds?: number | null): string => {
  if (seconds === undefined || seconds === null || seconds <= 0 || !isFinite(seconds)) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.round(seconds / 86400)}d`;
};

/**
 * Returns true if the upload task can be retried (AUTO, MANUAL, or Direct URL with a valid filePath/URL).
 */
export const canRetryUpload = (task?: UploadTask | null): boolean => {
  if (!task) return false;
  if (task.status !== "PAUSED" && task.status !== "CANCELLED" && task.status !== "FAILED") {
    return false;
  }
  if (task.source === "AUTO") return true;
  const fp = (task.filePath || "").trim();
  return Boolean(fp) && !fp.startsWith("[");
};

/**
 * Formats upload bandwidth transfer speed in bytes per second.
 */
export const formatSpeed = (bytesPerSecond?: number | null): string => {
  if (!bytesPerSecond || bytesPerSecond <= 0) return "0 B/s";
  const units = ["B/s", "KB/s", "MB/s", "GB/s", "TB/s"];
  let i = 0;
  let s = Number(bytesPerSecond);
  while (s >= 1024 && i < units.length - 1) {
    s /= 1024;
    i++;
  }
  return `${s.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
};

export interface HostBadgeMeta {
  icon: (cls?: string) => JSX.Element;
  label: string;
  cls: string;
}

/**
 * Returns icon, display label, and Tailwind color classes for a target host provider.
 */
export const getHostBadgeMeta = (host?: string | null): HostBadgeMeta => {
  if ((host || "").toLowerCase().trim() === "local") {
    return {
      icon: Icons.folder,
      label: "LOCAL",
      cls: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
    };
  }
  const b = getProviderBadge(host);
  return {
    icon: b.icon,
    label: b.upperLabel,
    cls: b.cls,
  };
};

/**
 * Compare upload tasks in LIFO order (newest task on top).
 */
export const compareUploadTasksLIFO = (
  a?: UploadTask | null,
  b?: UploadTask | null
): number => {
  const extractOrderMeta = (task?: UploadTask | null) => {
    const idStr = String(task?.id || "");
    let tsFromId = 0;
    let subIdx = 0;
    const autoMatch = idStr.match(/^auto_(\d+)_(\d+)_(\d+)_/);
    if (autoMatch) {
      const raw = Number(autoMatch[1]) || 0;
      tsFromId = raw > 1e15 ? raw / 1e6 : raw; // convert ns to ms
      subIdx = (Number(autoMatch[2]) || 0) * 1000 + (Number(autoMatch[3]) || 0);
    } else {
      const upMatch = idStr.match(/^(?:up_copy|copy_dl_task|copy_dl|copy_local|copyfolder|up|copy)_(\d+)_/);
      if (upMatch) {
        const raw = Number(upMatch[1]) || 0;
        tsFromId = raw > 1e15 ? raw / 1e6 : raw;
      }
    }
    const createdStr = task?.createdAt || task?.created_at;
    const parsed = createdStr ? new Date(createdStr).getTime() : 0;
    const createdMs = !isNaN(parsed) && parsed > 0 ? parsed : 0;
    return {
      timeMs: createdMs > 0 ? createdMs : tsFromId,
      tsFromId,
      subIdx,
    };
  };

  const metaA = extractOrderMeta(a);
  const metaB = extractOrderMeta(b);
  if (metaA.timeMs !== metaB.timeMs) {
    return metaB.timeMs - metaA.timeMs;
  }
  if (metaA.tsFromId !== metaB.tsFromId) {
    return metaB.tsFromId - metaA.tsFromId;
  }
  if (metaA.subIdx !== metaB.subIdx) {
    return metaB.subIdx - metaA.subIdx;
  }
  return String(b?.id || "").localeCompare(String(a?.id || ""));
};

export interface UploadRouteInfo {
  taskName: string;
  sourceHost: string;
  sourceFolder: string;
  sourceDisplay: string;
  destHost: string;
  destFolder: string;
  destDisplay: string;
  routeText: string;
  tooltip: string;
}

const formatHostWithAccount = (rawHost?: string | null, rawTitle?: string | null): string => {
  const hostKey = String(rawHost || "").trim();
  const title = String(rawTitle || "").trim();
  if (!hostKey) return "Cloud";
  if (hostKey.toLowerCase() === "local" || hostKey.toLowerCase() === "local file") {
    return "Local";
  }
  if (hostKey.toLowerCase() === "url") {
    return "URL";
  }
  const badge = getProviderBadge(hostKey);
  const label = badge.label || hostKey;
  if (
    title &&
    title.toLowerCase() !== label.toLowerCase() &&
    title.toLowerCase() !== hostKey.toLowerCase() &&
    title.toLowerCase() !== "local disk"
  ) {
    return `${label} (${title})`;
  }
  return label;
};

const extractLocalParentFolder = (filePath: string): string => {
  const parts = filePath.split(/[/\\]+/).filter(Boolean);
  if (parts.length < 2) return "Root";
  const parent = parts[parts.length - 2];
  if (!parent || /^[a-zA-Z]:$/.test(parent)) return "Root";
  return parent;
};

const parseHostAndAccountExpr = (expr: string): string => {
  const trimmed = expr.trim();
  const parenIdx = trimmed.indexOf(" (");
  if (parenIdx > 0 && trimmed.endsWith(")")) {
    const h = trimmed.slice(0, parenIdx).trim();
    const t = trimmed.slice(parenIdx + 2, -1).trim();
    return formatHostWithAccount(h, t);
  }
  return formatHostWithAccount(trimmed, "");
};

/**
 * Formats an upload/copy/sync task into a clear task name and
 * "Source / Folder → Destination / Folder" route summary.
 */
export const formatUploadRoute = (task: UploadTask): UploadRouteInfo => {
  const fp = String(task.filePath || task.file_path || "").trim();
  const rawName = String(task.name || task.file_name || task.filename || "").trim();
  const taskName = rawName || (fp ? fp.split(/[/\\]/).pop() || "Video File" : "Video File");

  const destHost = formatHostWithAccount(
    task.hostname || task.host || "cloud",
    task.accountTitle || task.account_title
  );
  let destFolder = String(
    task.folderName || task.folder_name || task.folderId || task.folder_id || ""
  ).trim();

  let sourceHost = "";
  let sourceFolder = String(task.srcFolderName || "").trim();
  const explicitSrcHost = String(task.srcHostname || "").trim();

  if (explicitSrcHost && explicitSrcHost.toLowerCase() !== "local" && explicitSrcHost.toLowerCase() !== "url") {
    sourceHost = formatHostWithAccount(explicitSrcHost, task.srcTitle);
    if (!sourceFolder) sourceFolder = "Root";
  }

  // Fallback / legacy parsing for virtual cross-host & Task Runner paths starting with "["
  if (fp.startsWith("[")) {
    const colonRunnerMatch = fp.match(/^\[Task Runner:\s*([^\]-]+?)\s*(?:->|➔)\s*([^\]]+)\]\s*(.*)$/);
    const bracketPairMatch = !colonRunnerMatch
      ? fp.match(/^\[([^\]-]+?)\s*(?:->|➔)\s*([^\]]+)\]\s*(.*)$/)
      : null;

    if (colonRunnerMatch || bracketPairMatch) {
      const m = (colonRunnerMatch || bracketPairMatch)!;
      if (!sourceHost) sourceHost = formatHostWithAccount(m[1], task.srcTitle);
      const fld = m[3].replace(/\/+$/, "").trim();
      if (!sourceFolder && fld) sourceFolder = fld;
    } else {
      const actionArrowMatch = fp.match(/^\[([^\]]+)\]\s*(.+?)\s*(?:➔|->)\s*(.+)$/);
      if (actionArrowMatch) {
        const srcExpr = actionArrowMatch[2].trim();
        const dstExpr = actionArrowMatch[3].trim();
        const srcSlash = srcExpr.indexOf(" / ");
        if (srcSlash > 0) {
          if (!sourceHost) sourceHost = parseHostAndAccountExpr(srcExpr.slice(0, srcSlash));
          if (!sourceFolder) sourceFolder = srcExpr.slice(srcSlash + 3).trim();
        } else if (!sourceHost) {
          sourceHost = parseHostAndAccountExpr(srcExpr);
        }

        const dstSlash = dstExpr.indexOf(" / ");
        if (dstSlash > 0 && !destFolder) {
          destFolder = dstExpr.slice(dstSlash + 3).trim();
        }
      }
    }
  }

  if (!sourceHost) {
    if (explicitSrcHost.toLowerCase() === "url" || /^https?:\/\//i.test(fp)) {
      sourceHost = "URL";
      try {
        const parsed = new URL(fp);
        sourceFolder = sourceFolder || parsed.hostname || "Remote URL";
      } catch {
        sourceFolder = sourceFolder || "Remote URL";
      }
    } else {
      sourceHost = "Local";
      if (!sourceFolder && fp && !fp.startsWith("[")) {
        sourceFolder = extractLocalParentFolder(fp);
      }
    }
  }

  if (!sourceFolder) sourceFolder = "Root";
  if (!destFolder) destFolder = "Root";

  const sourceDisplay = `${sourceHost} / ${sourceFolder}`;
  const destDisplay = `${destHost} / ${destFolder}`;
  const routeText = `${sourceDisplay} → ${destDisplay}`;
  const tooltip = fp && !fp.startsWith("[") ? `${taskName}\n${routeText}\n${fp}` : `${taskName}\n${routeText}`;

  return {
    taskName,
    sourceHost,
    sourceFolder,
    sourceDisplay,
    destHost,
    destFolder,
    destDisplay,
    routeText,
    tooltip,
  };
};
