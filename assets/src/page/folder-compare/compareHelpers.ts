import ws from "@/lib/ws";
import { getProviderBadge, getS3ProviderSpec } from "@/lib/providers";
import {
  normalizeCloudEntries,
  normalizeLocalEntries,
  type DiffFilter,
  type DiffRow,
  type PaneEntry,
  type PaneSource,
} from "./diff";
import { sourceToValue } from "./persistence";
import type { AccountOption } from "./types";

export async function fetchCloudAccountOptions(): Promise<AccountOption[]> {
  const opts: AccountOption[] = [
    { value: "local", label: "Local Computer (Downloads Root)", source: { kind: "local" } },
  ];
  const res = await ws.request("host/read", {});
  if (res && res.status === "ok" && res.host && typeof res.host === "object") {
    for (const [hostname, hostData] of Object.entries<any>(res.host)) {
      const uploads = Array.isArray(hostData?.upload) ? hostData.upload : [];
      for (const acc of uploads) {
        if (!acc?.title) continue;
        const badge = getProviderBadge(hostname);
        const s3Sub = hostname === "s3" ? getS3ProviderSpec(acc.device_id).name : undefined;
        const hostLabel = s3Sub ? `${s3Sub} (S3)` : badge.label;
        const source: PaneSource = {
          kind: "cloud",
          hostname,
          title: String(acc.title),
          s3ProviderName: s3Sub,
        };
        opts.push({
          value: sourceToValue(source),
          label: `${acc.title} — ${hostLabel}`,
          source,
        });
      }
    }
  }
  return opts;
}

export interface PaneListResult {
  ok: boolean;
  absPath: string;
  entries: PaneEntry[];
  error: string | null;
}

export async function fetchPaneEntries(
  src: PaneSource,
  folderId: string,
  noCache: boolean
): Promise<PaneListResult> {
  if (src.kind === "local") {
    const res = await ws.request("filemanager/list", { path: folderId });
    if (res && res.status === "ok") {
      const relPath = String(res.path || "");
      const absPath = String(res.abs_path || "");
      return {
        ok: true,
        absPath,
        entries: normalizeLocalEntries(res.files || [], relPath, absPath),
        error: null,
      };
    }
    return {
      ok: false,
      absPath: "",
      entries: [],
      error: res?.message || "Failed to list local folder",
    };
  }

  const res = await ws.request(`host/${src.hostname}-files`, {
    title: src.title,
    folder_id: folderId,
    fld_id: folderId,
    no_cache: noCache,
  });
  if (res && res.status === "ok") {
    return { ok: true, absPath: "", entries: normalizeCloudEntries(res), error: null };
  }
  return {
    ok: false,
    absPath: "",
    entries: [],
    error: res?.message || `Failed to list ${src.hostname} folder`,
  };
}

export function filterDiffRows(
  rows: DiffRow[],
  filter: DiffFilter,
  query: string
): DiffRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (q && !row.name.toLowerCase().includes(q)) return false;
    if (filter === "all") return true;
    if (filter === "diffs") {
      return (
        row.status === "left_only" ||
        row.status === "right_only" ||
        row.status === "size_diff" ||
        row.status === "folder_left" ||
        row.status === "folder_right"
      );
    }
    if (filter === "left_only") return row.status === "left_only" || row.status === "folder_left";
    if (filter === "right_only") return row.status === "right_only" || row.status === "folder_right";
    if (filter === "size_diff") return row.status === "size_diff";
    if (filter === "matched") return row.status === "matched" || row.status === "folder_both";
    return true;
  });
}
