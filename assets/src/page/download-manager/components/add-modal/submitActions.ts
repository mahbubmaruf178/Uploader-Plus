import ws from "@/lib/ws";
import { parseLines, readFileAsBase64 } from "../../helpers";
import { fetchTasks, showNotification } from "../../signals";
import type { AddDownloadState } from "./addDownloadState";
import type { AddMode, ResolvedResource } from "./types";

function buildResolvedItems(currentResolved: ResolvedResource[], customName: string) {
  const hasUsable =
    currentResolved.length > 0 && currentResolved.some((r) => !r.error && (r.finalUrl || r.extractor));
  if (!hasUsable) return undefined;
  return currentResolved
    .filter((r) => !r.error)
    .map((r) => ({
      url: r.finalUrl || r.url,
      name: currentResolved.length === 1 && customName.trim() ? customName.trim() : r.name || "",
      headers: r.headers || {},
    }));
}

function getSuccessMessage(mode: AddMode, response: any, fallbackCount: number): string {
  if (response.message) return response.message;
  const count = response.count || fallbackCount;
  if (mode === "torrent") return `Added ${count} magnet task(s)!`;
  if (mode === "file") return `Added ${count} torrent file(s)!`;
  return `Added ${count} download task(s)!`;
}

async function handleAddSuccess(
  s: AddDownloadState,
  response: any,
  mode: AddMode,
  fallbackCount: number
): Promise<void> {
  if (mode === "http") { s.setUrlInput(""); s.setResolvedList([]); }
  else if (mode === "torrent") s.setMagnetInput("");
  else s.setSelectedFiles([]);
  s.setCustomName("");
  s.setRedownloadPrompt(null);
  s.closeModal();
  showNotification(getSuccessMessage(mode, response, fallbackCount));
  await fetchTasks();
}

async function processAddResponse(
  s: AddDownloadState,
  response: any,
  payload: Record<string, any>,
  mode: AddMode,
  fallbackCount: number
): Promise<void> {
  if (response?.status === "ok") return handleAddSuccess(s, response, mode, fallbackCount);
  if (response?.status === "exists" && Array.isArray(response.existing) && response.existing.length > 0) {
    if (response.createdCount > 0) await fetchTasks();
    s.setRedownloadPrompt({
      existing: response.existing, payload, mode, fallbackCount,
      createdCount: response.createdCount || 0,
      message: response.message || "File already exists on disk.",
    });
    return;
  }
  const detail =
    response?.error || response?.message ||
    (Array.isArray(response?.errors) && response.errors.join("; ")) ||
    "Failed to create download task(s)";
  s.setError(detail);
}

async function submitHttpMode(s: AddDownloadState): Promise<void> {
  const lines = parseLines(s.urlInput());
  if (lines.length === 0) {
    s.setError("Please enter one or more HTTP/HTTPS, Pornhub/Video, or Magnet URLs (one per line)");
    return;
  }
  const resolvedItems = buildResolvedItems(s.resolvedList(), s.customName());
  const hasResolved = Boolean(resolvedItems && resolvedItems.length > 0);
  const payload = {
    url: hasResolved ? undefined : lines.join("\n"), urls: hasResolved ? undefined : lines,
    items: resolvedItems, name: lines.length === 1 ? s.customName().trim() : "",
    engine: "HTTP", connections: Number(s.connections()) || 8,
    deleteAfterUpload: s.deleteAfterUpload(), referer: s.refererHeader().trim(),
    cookie: s.cookieHeader().trim(), userAgent: s.userAgentHeader().trim(),
  };
  const response = await ws.request("download/add", payload);
  await processAddResponse(s, response, payload, "http", lines.length);
}

async function submitTorrentOrFileMode(s: AddDownloadState, mode: "torrent" | "file"): Promise<void> {
  if (mode === "torrent") {
    const lines = parseLines(s.magnetInput());
    if (lines.length === 0) { s.setError("Please enter one or more magnet links (one per line)"); return; }
    const payload = {
      magnet: lines.join("\n"), magnets: lines, engine: "TORRENT",
      name: lines.length === 1 ? s.customName().trim() : "", deleteAfterUpload: s.deleteAfterUpload(),
    };
    const res = await ws.request("download/add", payload);
    return processAddResponse(s, res, payload, "torrent", lines.length);
  }
  const files = s.selectedFiles();
  if (!files?.length) { s.setError("Please select one or more .torrent files"); return; }
  const encodedFiles = await Promise.all(files.map(readFileAsBase64));
  const payload = {
    files: encodedFiles, engine: "TORRENT", deleteAfterUpload: s.deleteAfterUpload(),
    name: encodedFiles.length === 1 ? s.customName().trim() || encodedFiles[0].name : "",
  };
  const res = await ws.request("download/add", payload);
  await processAddResponse(s, res, payload, "file", encodedFiles.length);
}

async function runConfirmRedownload(s: AddDownloadState): Promise<void> {
  const prompt = s.redownloadPrompt();
  if (!prompt || s.loading() || s.getSubmitting()) return;
  s.setSubmitting(true);
  s.setLoading(true);
  s.setError(null);
  try {
    const forcePayload = { ...prompt.payload, forceRedownload: true };
    const response = await ws.request("download/add", forcePayload);
    await processAddResponse(s, response, forcePayload, prompt.mode, prompt.fallbackCount);
  } catch (err: any) {
    s.setError(err?.message || "Failed to re-download task(s)");
    s.setRedownloadPrompt(null);
  } finally {
    s.setLoading(false);
    s.setSubmitting(false);
  }
}

async function runAddDownload(s: AddDownloadState): Promise<void> {
  if (s.loading() || s.getSubmitting()) return;
  if (!ws.socket || ws.socket.readyState !== WebSocket.OPEN) {
    s.setError("WebSocket is not connected. Please ensure Uploader Plus server is running.");
    return;
  }
  s.setSubmitting(true);
  s.setLoading(true);
  s.setError(null);
  try {
    const mode = s.addMode();
    await (mode === "http" ? submitHttpMode(s) : submitTorrentOrFileMode(s, mode));
  } catch (err: any) {
    s.setError(err?.message || "Failed to submit task(s)");
  } finally {
    s.setLoading(false);
    s.setSubmitting(false);
  }
}

export function createSubmitActions(s: AddDownloadState) {
  const handleCancelRedownload = () => {
    const created = (s.redownloadPrompt()?.createdCount || 0) > 0;
    s.setRedownloadPrompt(null);
    if (created) {
      s.closeModal();
      showNotification("Added new download(s); kept existing file(s) on disk.", "info");
    }
  };
  return {
    handleConfirmRedownload: () => runConfirmRedownload(s),
    handleCancelRedownload,
    handleAddDownload: () => runAddDownload(s),
  };
}
