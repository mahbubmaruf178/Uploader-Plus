// Pure helpers for File Manager
import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { providersSignal, getProviderBadge } from "@/lib/providers";
import type { HostAccount } from "@/types/app";

export interface HostProviderMeta {
  id: string;
  label: string;
  icon: (cls?: string) => JSX.Element;
  colorClass?: string;
  btnClass?: string;
}

export interface ConfiguredHostProvider extends HostProviderMeta {
  colorClass: string;
  btnClass: string;
  accounts: HostAccount[];
}

export const getHostProviders = (): Array<Required<HostProviderMeta>> =>
  providersSignal.value.map((p) => {
    const b = getProviderBadge(p.id);
    return {
      id: p.id,
      label: p.display_name,
      icon: (cls = "w-3.5 h-3.5") => b.icon(cls),
      colorClass: b.colorClass,
      btnClass: b.btnClass,
    };
  });

export const getHostMeta = (hostname: string): HostProviderMeta => {
  if (hostname === "all") {
    return { id: "all", label: "All Configured Hosts", icon: (cls = "w-3.5 h-3.5") => Icons.rocket(cls) };
  }
  const b = getProviderBadge(hostname);
  return {
    id: b.id,
    label: b.label,
    icon: (cls = "w-3.5 h-3.5") => b.icon(cls),
    colorClass: b.colorClass,
    btnClass: b.btnClass,
  };
};

export const isAccountConfigured = (acc: HostAccount | null | undefined): boolean => {
  if (!acc || typeof acc !== "object") return false;
  return Boolean(
    (acc.api_key && String(acc.api_key).trim()) ||
      (acc.username && String(acc.username).trim()) ||
      (acc.pass && String(acc.pass).trim()) ||
      (acc.refresh_token && String(acc.refresh_token).trim()) ||
      (acc.cookie && String(acc.cookie).trim()) ||
      (acc.share_id && String(acc.share_id).trim()) ||
      (acc.device_id && String(acc.device_id).trim()) ||
      (acc.title && String(acc.title).trim())
  );
};

export const joinPath = (base: string, name: string): string => {
  if (!base || base === ".") return name;
  return `${base.replace(/\/+$/, "")}/${name.replace(/^\/+/, "")}`;
};

export const parseSize = (s: string | number | null | undefined): number => {
  if (s == null || s === "") return 0;
  if (typeof s === "number") return Number.isFinite(s) ? s : 0;
  const trimmed = String(s).trim();
  if (!trimmed) return 0;
  const [num, unit] = trimmed.split(/\s+/);
  const n = parseFloat(num);
  if (!Number.isFinite(n)) return 0;
  switch (unit?.toLowerCase()) {
    case "kb":
    case "kib":
      return n * 1024;
    case "mb":
    case "mib":
      return n * 1024 * 1024;
    case "gb":
    case "gib":
      return n * 1024 * 1024 * 1024;
    case "tb":
    case "tib":
      return n * 1024 * 1024 * 1024 * 1024;
    default:
      return n;
  }
};

export const formatBytes = (bytes: number | null | undefined): string => {
  if (bytes == null) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = Number(bytes);
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${units[i]}`;
};

export const getFileFormatIcon = (ext: string, cls = "w-4 h-4"): JSX.Element => {
  switch (ext) {
    case "pdf":
      return Icons.fileText(cls);
    case "zip":
    case "rar":
    case "7z":
    case "tar":
    case "gz":
      return Icons.package(cls);
    case "png":
    case "jpg":
    case "jpeg":
    case "webp":
    case "gif":
    case "svg":
      return Icons.image(cls);
    case "mp4":
    case "mkv":
    case "avi":
    case "mov":
      return Icons.film(cls);
    case "mp3":
    case "wav":
    case "flac":
      return Icons.music(cls);
    case "txt":
    case "md":
    case "json":
    case "toml":
    case "yaml":
      return Icons.fileText(cls);
    case "exe":
    case "bat":
    case "msi":
      return Icons.settings(cls);
    default:
      return Icons.file(cls);
  }
};

export const getFileFormatBadgeStyle = (ext: string): string => {
  switch (ext) {
    case "pdf":
      return "bg-rose-500/5 text-rose-450 border-rose-500/20";
    case "zip":
    case "rar":
    case "7z":
      return "bg-amber-500/5 text-amber-400 border-amber-500/20";
    case "png":
    case "jpg":
    case "jpeg":
    case "webp":
      return "bg-sky-500/5 text-sky-400 border-sky-500/20";
    case "mp4":
    case "mkv":
      return "bg-purple-500/5 text-purple-400 border-purple-500/20";
    case "txt":
    case "md":
      return "bg-slate-500/5 text-slate-400 border-slate-500/20";
    default:
      return "bg-indigo-500/5 text-indigo-400 border-indigo-500/20";
  }
};

export const CATEGORY_EXTENSIONS: Record<string, string[]> = {
  videos: ["mp4", "mkv", "avi", "mov", "webm", "flv", "wmv", "m4v", "3gp", "ts"],
  audio: ["mp3", "wav", "flac", "aac", "ogg", "m4a", "opus", "wma"],
  archives: ["zip", "rar", "7z", "tar", "gz", "bz2", "xz", "iso", "tgz"],
  images: ["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "ico", "tiff"],
  documents: ["pdf", "txt", "md", "json", "toml", "yaml", "xml", "csv", "log", "doc", "docx", "xls", "xlsx"],
};

export interface CategoryMeta {
  id: "ALL" | "VIDEOS" | "AUDIO" | "ARCHIVES" | "IMAGES" | "DOCUMENTS";
  label: string;
  icon: (cls?: string) => JSX.Element;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: "ALL", label: "All Files", icon: (cls = "w-3.5 h-3.5") => Icons.folder(cls) },
  { id: "VIDEOS", label: "Videos", icon: (cls = "w-3.5 h-3.5") => Icons.film(cls) },
  { id: "AUDIO", label: "Audio", icon: (cls = "w-3.5 h-3.5") => Icons.music(cls) },
  { id: "ARCHIVES", label: "Archives", icon: (cls = "w-3.5 h-3.5") => Icons.package(cls) },
  { id: "IMAGES", label: "Images", icon: (cls = "w-3.5 h-3.5") => Icons.image(cls) },
  { id: "DOCUMENTS", label: "Documents", icon: (cls = "w-3.5 h-3.5") => Icons.fileText(cls) },
];

export const getFileExtension = (name: string): string => {
  if (!name || typeof name !== "string") return "";
  const parts = name.split(".");
  return parts.length > 1 ? (parts.pop() || "").toLowerCase() : "";
};

export const getFileCategory = (name: string): string => {
  const ext = getFileExtension(name);
  if (!ext) return "general";
  for (const [cat, extensions] of Object.entries(CATEGORY_EXTENSIONS)) {
    if (extensions.includes(ext)) {
      return cat;
    }
  }
  return "general";
};

export const isMediaVideo = (ext: string): boolean =>
  CATEGORY_EXTENSIONS.videos.includes(ext?.toLowerCase());
export const isMediaAudio = (ext: string): boolean =>
  CATEGORY_EXTENSIONS.audio.includes(ext?.toLowerCase());
export const isPreviewImage = (ext: string): boolean =>
  CATEGORY_EXTENSIONS.images.includes(ext?.toLowerCase());
export const isPreviewText = (ext: string): boolean =>
  ["txt", "md", "json", "toml", "yaml", "xml", "csv", "log", "js", "html", "css", "go"].includes(
    ext?.toLowerCase()
  );

export const getDownloadUrl = (filePath: string): string => {
  const token = typeof window !== "undefined" ? window.__UP_SESSION_TOKEN__ : "";
  const qPath = encodeURIComponent(filePath || "");
  const qToken = token ? `&token=${encodeURIComponent(token)}` : "";
  return `/api/files/download?path=${qPath}${qToken}`;
};

export const getStreamUrl = (filePath: string): string => {
  const token = typeof window !== "undefined" ? window.__UP_SESSION_TOKEN__ : "";
  const qPath = encodeURIComponent(filePath || "");
  const qToken = token ? `&token=${encodeURIComponent(token)}` : "";
  return `/api/files/stream?path=${qPath}${qToken}`;
};
