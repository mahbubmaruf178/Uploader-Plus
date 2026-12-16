export type AddMode = "http" | "torrent" | "file";

export interface ResolvedFormat {
  formatId: string;
  quality?: string;
  url: string;
  protocol?: string;
  size?: number;
  headers?: Record<string, string>;
}

export interface ResolvedResource {
  url?: string;
  finalUrl?: string;
  name?: string;
  title?: string;
  size?: number;
  contentType?: string;
  thumbnail?: string;
  extractor?: string;
  isHls?: boolean;
  headers?: Record<string, string>;
  formats?: ResolvedFormat[];
  selectedFormatId?: string;
  playlistUrls?: string[];
  error?: string;
}

export interface ExistingFileInfo {
  name: string;
  fileSize?: number;
  filePath?: string;
}

export interface RedownloadPromptState {
  existing: ExistingFileInfo[];
  payload: Record<string, any>;
  mode: AddMode;
  fallbackCount: number;
  createdCount: number;
  message: string;
}

export const CONNECTION_PRESETS = [1, 4, 8, 16, 32] as const;

const VIDEO_EXT_SET = new Set([
  "mp4",
  "mkv",
  "webm",
  "mov",
  "avi",
  "m4v",
  "flv",
  "ts",
  "mpg",
  "mpeg",
]);

export function getResolvedBadgeLabel(item: ResolvedResource): string {
  if (item.isHls) return "HLS → MP4";
  const rawName = (item.name || item.finalUrl || item.url || "").split("?")[0].split("#")[0];
  const extMatch = rawName.match(/\.([a-zA-Z0-9]{2,6})$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : "";
  if (ext && VIDEO_EXT_SET.has(ext)) {
    return `Direct ${ext.toUpperCase()}`;
  }
  if (item.extractor || (item.contentType || "").toLowerCase().startsWith("video/")) {
    return ext ? `Direct ${ext.toUpperCase()}` : "Direct Video";
  }
  if (ext) {
    return `Direct ${ext.toUpperCase()} File`;
  }
  return "Direct File";
}
