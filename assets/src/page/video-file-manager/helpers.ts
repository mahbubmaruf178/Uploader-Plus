import type { FileEntry } from "@/types/app";

export interface RemoteItem extends FileEntry {
  _type?: "folder" | "file";
  _key?: string;
  title?: string;
  file_title?: string;
  filecode?: string;
  code?: string;
  watch_url?: string;
  single_img?: string;
  splash_img?: string;
  thumb?: string;
  length?: number | string;
  uploaded?: string;
  created_at?: number | string;
  [key: string]: any;
}

export function formatBytes(bytes: number | string | null | undefined): string {
  const num = typeof bytes === "string" ? parseFloat(bytes) : bytes;
  if (!num || num === 0) return "—";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(num) / Math.log(k));
  return parseFloat((num / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export function formatSpeed(bytesPerSec: number | string | null | undefined): string {
  const n = Number(bytesPerSec);
  if (!n || n <= 0 || !Number.isFinite(n)) return "";
  const units = ["B/s", "KB/s", "MB/s", "GB/s", "TB/s"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export function formatDuration(sec: number | null | undefined): string {
  if (!sec) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatUnixMs(ms: number | string | null | undefined): string {
  if (!ms) return "—";
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export const FAVORITES_STORAGE_KEY = "up_vfm_favorites_v1";

export function loadFavoritesSet(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch (_) {
    return new Set();
  }
}

export function saveFavoritesSet(favSet: Set<string> | string[]): void {
  try {
    const arr = Array.from(favSet || []);
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(arr));
  } catch (_) {}
}

export function resolveItemName(item: RemoteItem | null | undefined): string {
  if (!item) return "";
  return item.name || item.title || item.file_title || item.filecode || item.code || "Untitled";
}

export function resolveItemID(item: RemoteItem | null | undefined): string {
  if (!item) return "";
  if (item._type === "folder") {
    const fid =
      item.fld_id !== undefined && item.fld_id !== null && item.fld_id !== ""
        ? item.fld_id
        : item.id !== undefined && item.id !== null && item.id !== ""
          ? item.id
          : item.code;
    return String(fid || "");
  }
  return String(item.file_code || item.filecode || item.id || item.code || "");
}

export function resolveItemShareURL(hostname: string, item: RemoteItem | null | undefined): string {
  if (!item) return "";
  if (item.url) return item.url;
  if (item.watch_url) return item.watch_url;
  if (item.link) return item.link;
  const code = resolveItemID(item);
  if (!code) return "";
  const h = (hostname || "").toLowerCase();
  if (h === "streamtape") {
    return `https://streamtape.com/v/${code}`;
  }
  if (h === "doodstream" || h === "dood") {
    return `https://dood.to/e/${code}`;
  }
  if (h === "mixdrop") {
    return `https://mixdrop.co/f/${code}`;
  }
  if (h === "lulustream") {
    return `https://lulustream.com/${code}.html`;
  }
  if (h === "voe") {
    return `https://voe.sx/${code}`;
  }
  return "";
}
