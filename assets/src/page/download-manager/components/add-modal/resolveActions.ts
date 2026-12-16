import ws from "@/lib/ws";
import { parseLines } from "../../helpers";
import { showNotification } from "../../signals";
import type { AddDownloadState } from "./addDownloadState";
import type { ResolvedResource } from "./types";

function mapResolvedResource(item: ResolvedResource): ResolvedResource {
  if (!Array.isArray(item.formats) || item.formats.length === 0) return item;
  const bestFmt = item.formats[0];
  return {
    ...item,
    selectedFormatId: bestFmt.formatId,
    finalUrl: bestFmt.url || item.finalUrl,
    headers: bestFmt.headers || item.headers || {},
    isHls: bestFmt.protocol === "m3u8_native" || item.isHls,
  };
}

function applyResolvedResponse(s: AddDownloadState, res: any): void {
  if (res?.status !== "ok") {
    if (res && (res.message || res.error)) s.setError(res.message || res.error);
    return;
  }
  const rawList: ResolvedResource[] = Array.isArray(res.resources)
    ? res.resources
    : res.resource
      ? [res.resource]
      : [];
  const list = rawList.map(mapResolvedResource);
  s.setResolvedList(list);
  if (list.length === 1 && list[0].name && !s.customName().trim()) {
    s.setCustomName(list[0].name);
  }
}

async function resolveUrls(s: AddDownloadState, targetUrl?: string): Promise<void> {
  const raw = targetUrl !== undefined ? targetUrl : s.urlInput();
  const lines = parseLines(raw).filter(
    (l) => l.toLowerCase().startsWith("http://") || l.toLowerCase().startsWith("https://")
  );
  if (lines.length === 0) return;
  s.setResolvingUrl(true);
  s.setError(null);
  try {
    const res = await ws.request("download/resolve", {
      url: lines.join("\n"), urls: lines,
      referer: s.refererHeader().trim(), cookie: s.cookieHeader().trim(), userAgent: s.userAgentHeader().trim(),
    });
    applyResolvedResponse(s, res);
  } catch (err: any) {
    s.setError("Probe failed: " + (err?.message || err));
  } finally {
    s.setResolvingUrl(false);
  }
}

function updateSelectedFormat(
  rm: ResolvedResource,
  formatId: string,
  isSingle: boolean,
  setCustomName: (v: string) => void
): ResolvedResource {
  if (!Array.isArray(rm.formats)) return rm;
  const chosen = rm.formats.find((f) => f.formatId === formatId);
  if (!chosen) return rm;
  const baseTitle = (rm.title || rm.name || "video")
    .replace(/\.(mp4|m3u8|webm|mkv)$/i, "")
    .replace(/\s+\[\d+p\]$/i, "");
  const newName = chosen.quality ? `${baseTitle} [${chosen.quality}].mp4` : `${baseTitle}.mp4`;
  if (isSingle) setCustomName(newName);
  return {
    ...rm, selectedFormatId: chosen.formatId, finalUrl: chosen.url, name: newName,
    headers: chosen.headers || rm.headers || {}, isHls: chosen.protocol === "m3u8_native",
  };
}

async function refreshTrackers(s: AddDownloadState): Promise<void> {
  s.setSyncingTrackers(true);
  try {
    const res = await ws.request("torrent/refresh_trackers", {});
    if (res?.count) {
      s.setTrackerCount(res.count);
      showNotification(res.message || `Synced ${res.count} public BitTorrent trackers!`);
    }
  } catch (_) {
    showNotification("Using built-in public trackers", "info");
  } finally {
    s.setSyncingTrackers(false);
  }
}

export function createResolveActions(s: AddDownloadState) {
  const handleResolveUrl = (targetUrl?: string) => resolveUrls(s, targetUrl);
  const handleSelectResolvedFormat = (itemIdx: number, formatId: string) =>
    s.setResolvedList((prev) =>
      prev.map((rm, idx) =>
        idx === itemIdx ? updateSelectedFormat(rm, formatId, prev.length === 1, s.setCustomName) : rm
      )
    );
  const handleExpandPlaylist = (entry: ResolvedResource) => {
    if (!entry?.playlistUrls?.length) return;
    s.setUrlInput(entry.playlistUrls.join("\n"));
    s.setResolvedList([]);
    showNotification(`Loaded ${entry.playlistUrls.length} videos from ${entry.extractor || "playlist"}!`);
  };
  return {
    handleResolveUrl,
    handleSelectResolvedFormat,
    handleExpandPlaylist,
    handleRefreshTrackers: () => refreshTrackers(s),
  };
}
