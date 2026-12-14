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
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "—";
  const whole = Math.floor(sec);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatUnixMs(ms: number | string | null | undefined): string {
  if (!ms) return "—";
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(ms);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function formatCreatedAt(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "number") {
    if (!Number.isFinite(val) || val <= 0) return "—";
    return formatUnixMs(val < 1e12 ? val * 1000 : val);
  }
  const str = String(val).trim();
  if (!str) return "—";
  if (/^\d+$/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num) && num > 0) {
      return formatUnixMs(num < 1e12 ? num * 1000 : num);
    }
  }
  return str;
}

const NON_DOWNLOADABLE_LOCAL_HOSTS = new Set([
  "doodstream",
  "dood",
  "voe",
  "lulustream",
  "mixdrop",
  "terabox",
  "ftp",
  "mega",
  "netstorage",
]);

const NON_SYNCABLE_SOURCE_HOSTS = new Set([
  "doodstream",
  "dood",
  "voe",
  "lulustream",
  "mixdrop",
  "terabox",
  "ftp",
]);

export function canDownloadToLocal(hostname: string): boolean {
  const h = (hostname || "").toLowerCase().trim();
  return Boolean(h) && !NON_DOWNLOADABLE_LOCAL_HOSTS.has(h);
}

export function canSyncFromSource(hostname: string): boolean {
  const h = (hostname || "").toLowerCase().trim();
  return Boolean(h) && !NON_SYNCABLE_SOURCE_HOSTS.has(h);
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
  if (!item || item._type === "folder") return "";
  const isHttp = (v: unknown): v is string =>
    typeof v === "string" && /^https?:\/\//i.test(v.trim());
  if (isHttp(item.url)) return item.url.trim();
  if (isHttp(item.watch_url)) return item.watch_url.trim();
  if (isHttp(item.link)) return item.link.trim();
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
