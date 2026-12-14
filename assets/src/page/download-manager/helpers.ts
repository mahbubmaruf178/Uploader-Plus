import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";

/**
 * Formats a raw byte count into a human-readable string.
 */
export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

/**
 * Formats transfer speed in bytes per second.
 */
export function formatSpeed(bytesPerSecond?: number | null): string {
  return formatBytes(bytesPerSecond) + "/s";
}

/**
 * Formats remaining download time into a countdown string.
 */
export function formatETA(seconds?: number | null): string {
  if (seconds === undefined || seconds === null || seconds <= 0 || !isFinite(seconds)) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.round(seconds / 86400)}d`;
}

export function isDownloadingStatus(status?: string | null): boolean {
  return status === "DOWNLOADING" || status === "STARTING" || status === "RESUMING";
}

export function canPauseDownload(status?: string | null): boolean {
  return isDownloadingStatus(status) || status === "QUEUED";
}

export function canResumeDownload(status?: string | null): boolean {
  return status === "PAUSED" || status === "FAILED" || status === "CANCELLED";
}

export interface IDMCategory {
  id: string;
  label: string;
  icon: (cls?: string) => JSX.Element;
}

/**
 * Standard smart category metadata.
 */
export const IDM_CATEGORIES: IDMCategory[] = [
  { id: "ALL", label: "All Categories", icon: (cls = "w-3.5 h-3.5") => Icons.folder(cls) },
  { id: "Video", label: "Video", icon: (cls = "w-3.5 h-3.5") => Icons.film(cls) },
  { id: "Compressed", label: "Compressed", icon: (cls = "w-3.5 h-3.5") => Icons.package(cls) },
  { id: "Music", label: "Music", icon: (cls = "w-3.5 h-3.5") => Icons.music(cls) },
  { id: "Programs", label: "Programs", icon: (cls = "w-3.5 h-3.5") => Icons.settings(cls) },
  { id: "Documents", label: "Documents", icon: (cls = "w-3.5 h-3.5") => Icons.fileText(cls) },
  { id: "General", label: "General", icon: (cls = "w-3.5 h-3.5") => Icons.folderOpen(cls) },
];

/**
 * Client-side file category classifier based on file extensions and naming patterns.
 */
export function classifyClientSide(task?: DownloadTask | null): string {
  if (!task) return "General";
  if (task.category && task.category !== "General") return task.category;
  const name = (task.name || "").toLowerCase();
  if (/\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v|ts|mp5|mpeg|mpg)$/i.test(name)) return "Video";
  if (/\.(zip|rar|7z|tar|gz|bz2|xz|iso|tgz)$/i.test(name)) return "Compressed";
  if (/\.(mp3|flac|wav|aac|ogg|m4a|opus|wma)$/i.test(name)) return "Music";
  if (/\.(exe|msi|dmg|pkg|deb|rpm|apk|appimage|bat|sh)$/i.test(name)) return "Programs";
  if (/\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|epub|csv|md)$/i.test(name)) return "Documents";
  if (name.includes("1080p") || name.includes("720p") || name.includes("480p") || name.includes("2160p")) return "Video";
  return task.category || "General";
}

/**
 * Splits multi-line URL/magnet input while stitching line-wrapped magnet links.
 */
export function parseLines(str?: string | null): string[] {
  const raw = (str || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const line of raw) {
    if (
      out.length > 0 &&
      out[out.length - 1].toLowerCase().startsWith("magnet:?") &&
      !line.toLowerCase().startsWith("magnet:") &&
      !line.toLowerCase().startsWith("http://") &&
      !line.toLowerCase().startsWith("https://")
    ) {
      // Continuation of a line-wrapped magnet link
      out[out.length - 1] += line;
    } else {
      out.push(line);
    }
  }

  // Clean and normalize each line
  return out.map((item) => {
    let s = item.trim();
    if (s.toLowerCase().startsWith("magnet:?")) {
      s = "magnet:?" + s.slice(8).trim();
      // Strip trailing broken/incomplete trackers like &tr=udp:/ or trailing &
      s = s.replace(/&(tr=(udp|http):\/?\/?|tr=|\s*)$/gi, "").replace(/&+$/, "");
    }
    return s;
  });
}

/**
 * Reads a browser File as a base64-encoded payload.
 */
export function readFileAsBase64(file: File): Promise<{ name: string; fileData: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const result = e.target?.result;
        if (!(result instanceof ArrayBuffer)) {
          reject(new Error(`Unexpected non-binary read result for ${file.name}`));
          return;
        }
        const bytes = new Uint8Array(result);
        let binary = "";
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        resolve({ name: file.name, fileData: btoa(binary) });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error(`Failed reading ${file.name}`));
    reader.readAsArrayBuffer(file);
  });
}

export function getTaskTimestamp(task?: DownloadTask | null): number {
  if (!task) return 0;
  const dateStr = task.createdAt || task.created_at;
  if (dateStr) {
    const t = new Date(dateStr).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  const idStr = String(task.id || "");
  const m = idStr.match(/^task_(\d+)/);
  if (m) {
    const raw = Number(m[1]) || 0;
    if (raw > 1e15) return raw / 1e6; // nano to ms
    if (raw > 1e11) return raw; // already ms
    if (raw > 1e8) return raw * 1000; // sec to ms
  }
  const nameMatch = String(task.name || "").match(/download_(\d+)/);
  if (nameMatch) {
    const sec = Number(nameMatch[1]) || 0;
    if (sec > 1e8) return sec * 1000;
  }
  return 0;
}

export function parseTaskTieBreaker(idStr?: string | number | null): { nano: number; seq: number } {
  const m = String(idStr || "").match(/^task_(\d+)(?:_(\d+))?$/);
  if (m) {
    return {
      nano: Number(m[1]) || 0,
      seq: Number(m[2]) || 0,
    };
  }
  return { nano: 0, seq: 0 };
}

export function compareLIFO(a?: DownloadTask | null, b?: DownloadTask | null): number {
  const timeA = getTaskTimestamp(a);
  const timeB = getTaskTimestamp(b);
  if (timeA !== timeB) {
    return timeB - timeA; // Newest first (largest timestamp on top)
  }
  const tbA = parseTaskTieBreaker(a?.id);
  const tbB = parseTaskTieBreaker(b?.id);
  if (tbA.nano !== tbB.nano && (tbA.nano > 0 || tbB.nano > 0)) {
    return tbB.nano - tbA.nano;
  }
  if (tbA.seq !== tbB.seq && (tbA.seq > 0 || tbB.seq > 0)) {
    return tbB.seq - tbA.seq;
  }
  return String(b?.id || "").localeCompare(String(a?.id || ""));
}
