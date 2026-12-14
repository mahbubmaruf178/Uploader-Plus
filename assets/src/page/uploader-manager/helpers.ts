import type { JSX } from "solid-js";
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
      const upMatch = idStr.match(/^(?:up_copy|up|copy)_(\d+)_/);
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
