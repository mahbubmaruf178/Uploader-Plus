import { formatBytes, formatDuration, resolveItemID, type RemoteItem } from "../../helpers";
import type { RemoteListPage, SortField } from "./types";

const VALID_PAGE_SIZES = [10, 25, 50, 100, 200];

export function getInitialPageSize(): number {
  try {
    const saved = parseInt(localStorage.getItem("up_cloud_page_size") || "25", 10);
    if (VALID_PAGE_SIZES.includes(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 25;
}

export function savePageSize(nextSize: number): void {
  try {
    localStorage.setItem("up_cloud_page_size", String(nextSize));
  } catch {
    // Ignore storage access errors
  }
}

export function buildPageNumbers(curr: number, total: number): Array<number | string> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const nums: Array<number | string> = [1];
  const left = Math.max(2, curr - 1);
  const right = Math.min(total - 1, curr + 1);
  if (left > 2) nums.push("…");
  for (let p = left; p <= right; p++) nums.push(p);
  if (right < total - 1) nums.push("…");
  nums.push(total);
  return nums;
}

function splitRemoteItems(list: RemoteItem[]): { folders: RemoteItem[]; files: RemoteItem[] } {
  const folders: RemoteItem[] = [];
  const files: RemoteItem[] = [];
  for (const item of list) {
    if (item?.type === "folder") folders.push(item);
    else files.push(item);
  }
  return { folders, files };
}

export function extractRemoteList(data: any): RemoteListPage {
  let folders: RemoteItem[];
  let files: RemoteItem[];
  if (Array.isArray(data?.list)) {
    ({ folders, files } = splitRemoteItems(data.list as RemoteItem[]));
  } else {
    const r = data?.data?.result || data?.data || {};
    folders = Array.isArray(r.folders) ? r.folders : [];
    files = Array.isArray(r.files) ? r.files : [];
  }
  const pg = data?.pagination || data?.data?.pagination || {};
  const nextToken = typeof pg.next_token === "string" ? pg.next_token.trim() : "";
  return { folders, files, nextToken, hasMore: Boolean(pg.has_more && nextToken) };
}

export function mergeUniqueItems(
  prev: RemoteItem[],
  incoming: RemoteItem[],
  fallbackKey: (item: RemoteItem) => string
): RemoteItem[] {
  const keyOf = (item: RemoteItem) => resolveItemID(item) || fallbackKey(item);
  const seen = new Set(prev.map(keyOf));
  const merged = [...prev];
  for (const item of incoming) {
    const k = keyOf(item);
    if (!k || !seen.has(k)) {
      if (k) seen.add(k);
      merged.push(item);
    }
  }
  return merged;
}

export function formatFileSizeOrDuration(item: RemoteItem): string {
  const sz = Number(item.size || 0);
  if (sz > 0) return formatBytes(sz);
  const dur = Number(item.length || 0);
  return dur > 0 ? formatDuration(dur) : "—";
}

export function compareRemoteFiles(a: RemoteItem, b: RemoteItem, field: SortField, dirMul: number): number {
  if (field === "views") {
    return (parseInt(String(a.views || 0), 10) - parseInt(String(b.views || 0), 10)) * dirMul;
  }
  if (field === "size") {
    return (parseInt(String(a.size || 0), 10) - parseInt(String(b.size || 0), 10)) * dirMul;
  }
  if (field === "uploaded") {
    return String(a.uploaded ?? a.created_at ?? "").localeCompare(String(b.uploaded ?? b.created_at ?? "")) * dirMul;
  }
  const nameA = a.title || a.name || a.file_code || "";
  const nameB = b.title || b.name || b.file_code || "";
  return nameA.localeCompare(nameB) * dirMul;
}

export function filterAndSortFolders(folders: RemoteItem[], query: string, sortDir: "asc" | "desc"): RemoteItem[] {
  const q = query.trim().toLowerCase();
  const dirMul = sortDir === "asc" ? 1 : -1;
  const list = folders
    .filter((f) => !q || (f.name || "").toLowerCase().includes(q))
    .map((f, idx) => ({ ...f, _type: "folder" as const, _key: "f_" + (f.fld_id ?? f.id ?? f.code ?? idx) }));
  return list.sort((a, b) => (a.name || "").localeCompare(b.name || "") * dirMul);
}

export function filterAndSortFiles(
  files: RemoteItem[],
  query: string,
  field: SortField,
  sortDir: "asc" | "desc"
): RemoteItem[] {
  const q = query.trim().toLowerCase();
  const dirMul = sortDir === "asc" ? 1 : -1;
  const list = files
    .filter((f) => !q || (f.title || f.name || f.file_code || f.filecode || "").toLowerCase().includes(q))
    .map((f, idx) => ({ ...f, _type: "file" as const, _key: "fi_" + (f.file_code || f.filecode || f.code || f.id || idx) }));
  return list.sort((a, b) => compareRemoteFiles(a, b, field, dirMul));
}
