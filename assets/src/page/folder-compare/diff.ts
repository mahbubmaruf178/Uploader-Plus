/**
 * Visual Folder Comparison diff engine and entry normalization helpers.
 * Supports Local Computer <-> Cloud, Cloud <-> Cloud, and Local <-> Local comparisons.
 */

export interface LocalPaneSource {
  kind: "local";
}

export interface CloudPaneSource {
  kind: "cloud";
  hostname: string;
  title: string;
  s3ProviderName?: string;
}

export type PaneSource = LocalPaneSource | CloudPaneSource;

export interface PaneEntry {
  id: string;
  name: string;
  isFolder: boolean;
  size: number;
  modTime: string;
  rawPath?: string;
  downloadUrl?: string;
}

export type DiffStatus =
  | "left_only"
  | "right_only"
  | "size_diff"
  | "matched"
  | "folder_both"
  | "folder_left"
  | "folder_right";

export type DiffFilter = "all" | "diffs" | "left_only" | "right_only" | "size_diff" | "matched";

export type CompareStrategy = "ignore_existing" | "size_only" | "size_mtime" | "update_newer";

export interface DiffRow {
  key: string;
  name: string;
  isFolder: boolean;
  status: DiffStatus;
  left: PaneEntry | null;
  right: PaneEntry | null;
}

export interface DiffStats {
  total: number;
  leftOnly: number;
  rightOnly: number;
  sizeDiff: number;
  matched: number;
  sharedFolders: number;
  totalDiffs: number;
  leftBytes: number;
  rightBytes: number;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx >= 2 ? 2 : 1)} ${units[idx]}`;
}

export function formatShortDate(raw?: string | number | null): string {
  if (raw === null || raw === undefined || raw === "") return "—";
  const dt = typeof raw === "number" ? new Date(raw > 1e12 ? raw : raw * 1000) : new Date(String(raw));
  if (Number.isNaN(dt.getTime())) return String(raw);
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "2-digit" });
}

export function normalizeLocalEntries(
  files: any[],
  baseRelPath: string,
  baseAbsPath: string
): PaneEntry[] {
  if (!Array.isArray(files)) return [];
  const normRel = baseRelPath.replace(/^\/+|\/+$/g, "");
  const sep = baseAbsPath.includes("\\") ? "\\" : "/";
  const cleanAbs = baseAbsPath.replace(/[\\/]+$/, "");

  return files
    .filter((f) => f && f.name)
    .map((f) => {
      const name = String(f.name);
      const isFolder = Boolean(f.isDir ?? f.is_dir ?? f.type === "folder");
      const rel = normRel ? `${normRel}/${name}` : name;
      const abs = cleanAbs ? `${cleanAbs}${sep}${name}` : rel;
      return {
        id: rel,
        name,
        isFolder,
        size: isFolder ? 0 : Number(f.size || 0),
        modTime: String(f.modTime || f.mod_time || f.updated_at || ""),
        rawPath: abs,
      };
    });
}

export function normalizeCloudEntries(res: any): PaneEntry[] {
  if (!res || typeof res !== "object") return [];
  const out: PaneEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (raw: any, forcedFolder?: boolean) => {
    if (!raw || typeof raw !== "object") return;
    const isFolder =
      forcedFolder !== undefined
        ? forcedFolder
        : String(raw.type || "").toLowerCase() === "folder" ||
          String(raw.mime_type || raw.mimeType || "") === "application/vnd.google-apps.folder";

    const id = String(
      isFolder
        ? raw.fld_id || raw.id || raw.code || raw.path || ""
        : raw.file_code || raw.filecode || raw.id || raw.code || raw.path || ""
    ).trim();

    let name = String(
      raw.name || raw.title || raw.file_title || raw.file_name || raw.filename || ""
    ).trim();
    if (!name && id) {
      const trimmed = id.replace(/\/+$/, "");
      name = trimmed.split("/").pop() || trimmed;
    }
    if (!name) return;

    const dedupeKey = `${isFolder ? "d" : "f"}:${id || name.toLowerCase()}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    out.push({
      id: id || name,
      name,
      isFolder,
      size: isFolder ? 0 : Number(raw.size || raw.length || raw.bytes || 0),
      modTime: String(raw.uploaded || raw.created_at || raw.mod_time || raw.modified_at || ""),
      downloadUrl: String(raw.download_url || raw.link || raw.url || raw.embed_url || ""),
    });
  };

  if (Array.isArray(res.list)) {
    for (const item of res.list) {
      pushEntry(item);
    }
    return out;
  }

  const container = res.result && typeof res.result === "object" ? res.result : res;
  if (Array.isArray(container.folders)) {
    for (const f of container.folders) pushEntry(f, true);
  }
  if (Array.isArray(container.files)) {
    for (const f of container.files) pushEntry(f, false);
  }
  return out;
}

export function buildDiffRows(
  leftEntries: PaneEntry[],
  rightEntries: PaneEntry[]
): { rows: DiffRow[]; stats: DiffStats } {
  const leftMap = new Map<string, PaneEntry>();
  const rightMap = new Map<string, PaneEntry>();
  const keys = new Set<string>();

  let leftBytes = 0;
  let rightBytes = 0;

  for (const e of leftEntries) {
    const k = `${e.isFolder ? "d" : "f"}:${e.name.toLowerCase()}`;
    if (!leftMap.has(k)) {
      leftMap.set(k, e);
      keys.add(k);
    }
    if (!e.isFolder) leftBytes += e.size || 0;
  }
  for (const e of rightEntries) {
    const k = `${e.isFolder ? "d" : "f"}:${e.name.toLowerCase()}`;
    if (!rightMap.has(k)) {
      rightMap.set(k, e);
      keys.add(k);
    }
    if (!e.isFolder) rightBytes += e.size || 0;
  }

  const rows: DiffRow[] = [];
  const stats: DiffStats = {
    total: 0,
    leftOnly: 0,
    rightOnly: 0,
    sizeDiff: 0,
    matched: 0,
    sharedFolders: 0,
    totalDiffs: 0,
    leftBytes,
    rightBytes,
  };

  for (const k of keys) {
    const left = leftMap.get(k) || null;
    const right = rightMap.get(k) || null;
    const sample = (left || right)!;
    let status: DiffStatus;

    if (sample.isFolder) {
      if (left && right) {
        status = "folder_both";
        stats.sharedFolders++;
      } else if (left) {
        status = "folder_left";
        stats.leftOnly++;
        stats.totalDiffs++;
      } else {
        status = "folder_right";
        stats.rightOnly++;
        stats.totalDiffs++;
      }
    } else if (left && !right) {
      status = "left_only";
      stats.leftOnly++;
      stats.totalDiffs++;
    } else if (!left && right) {
      status = "right_only";
      stats.rightOnly++;
      stats.totalDiffs++;
    } else {
      const lSize = left!.size || 0;
      const rSize = right!.size || 0;
      if (lSize > 0 && rSize > 0 && lSize !== rSize) {
        status = "size_diff";
        stats.sizeDiff++;
        stats.totalDiffs++;
      } else {
        status = "matched";
        stats.matched++;
      }
    }

    rows.push({
      key: k,
      name: sample.name,
      isFolder: sample.isFolder,
      status,
      left,
      right,
    });
  }

  rows.sort((a, b) => {
    if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  });

  stats.total = rows.length;
  return { rows, stats };
}

export function isRowEligibleForCopy(
  row: DiffRow,
  direction: "ltr" | "rtl",
  strategy: CompareStrategy
): boolean {
  if (direction === "ltr") {
    if (!row.left) return false;
    if (row.status === "left_only" || row.status === "folder_left") return true;
    if (row.status === "size_diff") return strategy !== "ignore_existing";
    if (row.status === "folder_both") return true;
    return false;
  }
  if (!row.right) return false;
  if (row.status === "right_only" || row.status === "folder_right") return true;
  if (row.status === "size_diff") return strategy !== "ignore_existing";
  if (row.status === "folder_both") return true;
  return false;
}
