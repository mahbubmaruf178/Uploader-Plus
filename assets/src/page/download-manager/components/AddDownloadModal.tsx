import { For, Show, createMemo, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import { showAddModalSignal, fetchTasks, showNotification } from "../signals";
import { parseLines, readFileAsBase64, formatBytes } from "../helpers";

type AddMode = "http" | "torrent" | "file";

interface ResolvedFormat {
  formatId: string;
  quality?: string;
  url: string;
  protocol?: string;
  size?: number;
  headers?: Record<string, string>;
}

interface ResolvedResource {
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

const VIDEO_EXT_SET = new Set(["mp4", "mkv", "webm", "mov", "avi", "m4v", "flv", "ts", "mpg", "mpeg"]);

function getResolvedBadgeLabel(item: ResolvedResource): string {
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

interface ExistingFileInfo {
  name: string;
  fileSize?: number;
  filePath?: string;
}

interface RedownloadPromptState {
  existing: ExistingFileInfo[];
  payload: Record<string, any>;
  mode: AddMode;
  fallbackCount: number;
  createdCount: number;
  message: string;
}

const CONNECTION_PRESETS = [1, 4, 8, 16, 32] as const;

export function AddDownloadModal(): JSX.Element {
  const [addMode, setAddMode] = createSignal<AddMode>("http");
  const [urlInput, setUrlInput] = createSignal("");
  const [magnetInput, setMagnetInput] = createSignal("");
  const [customName, setCustomName] = createSignal("");
  const [selectedFiles, setSelectedFiles] = createSignal<File[]>([]);
  const [connections, setConnections] = createSignal(8);
  const [deleteAfterUpload, setDeleteAfterUpload] = createSignal(false);
  const [showAdvancedHeaders, setShowAdvancedHeaders] = createSignal(false);
  const [refererHeader, setRefererHeader] = createSignal("");
  const [cookieHeader, setCookieHeader] = createSignal("");
  const [userAgentHeader, setUserAgentHeader] = createSignal("");
  const [resolvedList, setResolvedList] = createSignal<ResolvedResource[]>([]);
  const [resolvingUrl, setResolvingUrl] = createSignal(false);
  const [syncingTrackers, setSyncingTrackers] = createSignal(false);
  const [trackerCount, setTrackerCount] = createSignal(16);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [redownloadPrompt, setRedownloadPrompt] = createSignal<RedownloadPromptState | null>(null);

  let fileInputRef: HTMLInputElement | undefined;
  let isSubmitting = false;

  const urlLinesCount = createMemo(() => parseLines(urlInput()).length);
  const magnetLinesCount = createMemo(() => parseLines(magnetInput()).length);

  const closeModal = () => {
    showAddModalSignal.value = false;
  };

  // Lock body scroll while modal is open so the background never scrolls
  onMount(() => {
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    onCleanup(() => {
      document.body.style.overflow = orig;
    });
  });

  // Probe one or multiple HTTP URLs using the resource resolver
  const handleResolveUrl = async (targetUrl?: string) => {
    const raw = targetUrl !== undefined ? targetUrl : urlInput();
    const lines = parseLines(raw).filter(
      (l) => l.toLowerCase().startsWith("http://") || l.toLowerCase().startsWith("https://")
    );
    if (lines.length === 0) return;

    setResolvingUrl(true);
    setError(null);
    try {
      const res = await ws.request("download/resolve", {
        url: lines.join("\n"),
        urls: lines,
        referer: refererHeader().trim(),
        cookie: cookieHeader().trim(),
        userAgent: userAgentHeader().trim(),
      });
      if (res && res.status === "ok") {
        const list: ResolvedResource[] = (
          Array.isArray(res.resources)
            ? res.resources
            : res.resource
              ? [res.resource]
              : []
        ).map((item: ResolvedResource) => {
          if (Array.isArray(item.formats) && item.formats.length > 0) {
            const bestFmt = item.formats[0];
            return {
              ...item,
              selectedFormatId: bestFmt.formatId,
              finalUrl: bestFmt.url || item.finalUrl,
              headers: bestFmt.headers || item.headers || {},
              isHls: bestFmt.protocol === "m3u8_native" || item.isHls,
            };
          }
          return item;
        });
        setResolvedList(list);
        if (list.length === 1 && list[0].name && !customName().trim()) {
          setCustomName(list[0].name);
        }
      } else if (res && (res.message || res.error)) {
        setError(res.message || res.error);
      }
    } catch (err: any) {
      setError("Probe failed: " + (err?.message || err));
    } finally {
      setResolvingUrl(false);
    }
  };

  // Switch video quality format for a resolved adult/video site item
  const handleSelectResolvedFormat = (itemIdx: number, formatId: string) => {
    setResolvedList((prev) =>
      prev.map((rm, idx) => {
        if (idx !== itemIdx || !Array.isArray(rm.formats)) return rm;
        const chosen = rm.formats.find((f) => f.formatId === formatId);
        if (!chosen) return rm;
        const baseTitle = (rm.title || rm.name || "video")
          .replace(/\.(mp4|m3u8|webm|mkv)$/i, "")
          .replace(/\s+\[\d+p\]$/i, "");
        const newName = chosen.quality ? `${baseTitle} [${chosen.quality}].mp4` : `${baseTitle}.mp4`;
        if (prev.length === 1) {
          setCustomName(newName);
        }
        return {
          ...rm,
          selectedFormatId: chosen.formatId,
          finalUrl: chosen.url,
          name: newName,
          headers: chosen.headers || rm.headers || {},
          isHls: chosen.protocol === "m3u8_native",
        };
      })
    );
  };

  // Expand a playlist into individual video URLs
  const handleExpandPlaylist = (playlistEntry: ResolvedResource) => {
    if (
      !playlistEntry ||
      !Array.isArray(playlistEntry.playlistUrls) ||
      playlistEntry.playlistUrls.length === 0
    ) {
      return;
    }
    const expanded = playlistEntry.playlistUrls.join("\n");
    setUrlInput(expanded);
    setResolvedList([]);
    showNotification(
      `Loaded ${playlistEntry.playlistUrls.length} videos from ${playlistEntry.extractor || "playlist"}!`
    );
  };

  // Sync BitTorrent Public Trackers
  const handleRefreshTrackers = async () => {
    setSyncingTrackers(true);
    try {
      const res = await ws.request("torrent/refresh_trackers", {});
      if (res && res.count) {
        setTrackerCount(res.count);
        showNotification(res.message || `Synced ${res.count} public BitTorrent trackers!`);
      }
    } catch (_) {
      showNotification("Using built-in public trackers", "info");
    } finally {
      setSyncingTrackers(false);
    }
  };

  // Process server response for download/add (including file-already-exists confirmation prompt)
  const processAddResponse = async (
    response: any,
    payload: Record<string, any>,
    mode: AddMode,
    fallbackCount: number
  ) => {
    if (response && response.status === "ok") {
      if (mode === "http") {
        setUrlInput("");
        setResolvedList([]);
      } else if (mode === "torrent") {
        setMagnetInput("");
      } else if (mode === "file") {
        setSelectedFiles([]);
      }
      setCustomName("");
      setRedownloadPrompt(null);
      closeModal();
      const defaultMsg =
        mode === "torrent"
          ? `Added ${response.count || fallbackCount} magnet task(s)!`
          : mode === "file"
            ? `Added ${response.count || fallbackCount} torrent file(s)!`
            : `Added ${response.count || fallbackCount} download task(s)!`;
      showNotification(response.message || defaultMsg);
      await fetchTasks();
      return;
    }

    if (
      response &&
      response.status === "exists" &&
      Array.isArray(response.existing) &&
      response.existing.length > 0
    ) {
      if (response.createdCount > 0) {
        await fetchTasks();
      }
      setRedownloadPrompt({
        existing: response.existing,
        payload,
        mode,
        fallbackCount,
        createdCount: response.createdCount || 0,
        message: response.message || "File already exists on disk.",
      });
      return;
    }

    const detail =
      (response && (response.error || response.message)) ||
      (response && Array.isArray(response.errors) && response.errors.join("; ")) ||
      "Failed to create download task(s)";
    setError(detail);
  };

  // Confirm re-downloading existing file(s) with forceRedownload=true
  const handleConfirmRedownload = async () => {
    const prompt = redownloadPrompt();
    if (!prompt || loading() || isSubmitting) return;
    isSubmitting = true;
    setLoading(true);
    setError(null);

    try {
      const { payload, mode, fallbackCount } = prompt;
      const forcePayload = { ...payload, forceRedownload: true };
      const response = await ws.request("download/add", forcePayload);
      await processAddResponse(response, forcePayload, mode, fallbackCount);
    } catch (err: any) {
      setError(err?.message || "Failed to re-download task(s)");
      setRedownloadPrompt(null);
    } finally {
      setLoading(false);
      isSubmitting = false;
    }
  };

  const handleCancelRedownload = () => {
    const prompt = redownloadPrompt();
    const created = prompt && prompt.createdCount > 0;
    setRedownloadPrompt(null);
    if (created) {
      closeModal();
      showNotification("Added new download(s); kept existing file(s) on disk.", "info");
    }
  };

  // Handle Add Download Task
  const handleAddDownload = async () => {
    if (loading() || isSubmitting) return;
    isSubmitting = true;
    setLoading(true);
    setError(null);

    if (!ws.socket || ws.socket.readyState !== WebSocket.OPEN) {
      setError("WebSocket is not connected. Please ensure Uploader Plus server is running.");
      setLoading(false);
      isSubmitting = false;
      return;
    }

    try {
      const mode = addMode();
      if (mode === "http") {
        const lines = parseLines(urlInput());
        if (lines.length === 0) {
          setError(
            "Please enter one or more HTTP/HTTPS, Pornhub/Video, or Magnet URLs (one per line)"
          );
          setLoading(false);
          isSubmitting = false;
          return;
        }

        const currentResolved = resolvedList();
        const resolvedItems =
          currentResolved.length > 0 &&
          currentResolved.some((r) => !r.error && (r.finalUrl || r.extractor))
            ? currentResolved
                .filter((r) => !r.error)
                .map((r) => ({
                  url: r.finalUrl || r.url,
                  name:
                    currentResolved.length === 1 && customName().trim()
                      ? customName().trim()
                      : r.name || "",
                  headers: r.headers || {},
                }))
            : undefined;

        const hasResolved = resolvedItems && resolvedItems.length > 0;
        const payload = {
          url: hasResolved ? undefined : lines.join("\n"),
          urls: hasResolved ? undefined : lines,
          items: resolvedItems,
          name: lines.length === 1 ? customName().trim() : "",
          engine: "HTTP",
          connections: Number(connections()) || 8,
          deleteAfterUpload: deleteAfterUpload(),
          referer: refererHeader().trim(),
          cookie: cookieHeader().trim(),
          userAgent: userAgentHeader().trim(),
        };
        const response = await ws.request("download/add", payload);
        await processAddResponse(response, payload, "http", lines.length);
      } else if (mode === "torrent") {
        const lines = parseLines(magnetInput());
        if (lines.length === 0) {
          setError("Please enter one or more magnet links (one per line)");
          setLoading(false);
          isSubmitting = false;
          return;
        }

        const payload = {
          magnet: lines.join("\n"),
          magnets: lines,
          name: lines.length === 1 ? customName().trim() : "",
          engine: "TORRENT",
          deleteAfterUpload: deleteAfterUpload(),
        };
        const response = await ws.request("download/add", payload);
        await processAddResponse(response, payload, "torrent", lines.length);
      } else if (mode === "file") {
        const files = selectedFiles();
        if (!files || files.length === 0) {
          setError("Please select one or more .torrent files");
          setLoading(false);
          isSubmitting = false;
          return;
        }

        const encodedFiles = await Promise.all(files.map(readFileAsBase64));

        const payload = {
          files: encodedFiles,
          name: encodedFiles.length === 1 ? customName().trim() || encodedFiles[0].name : "",
          engine: "TORRENT",
          deleteAfterUpload: deleteAfterUpload(),
        };
        const response = await ws.request("download/add", payload);
        await processAddResponse(response, payload, "file", encodedFiles.length);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to submit task(s)");
    } finally {
      setLoading(false);
      isSubmitting = false;
    }
  };

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        class="bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden max-h-[85dvh] relative"
      >
        {/* Modal Sticky Header */}
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0 bg-[#0D1424]">
          <h2 class="text-sm font-bold text-white flex items-center gap-2">
            <span>Create New Download Task</span>
          </h2>
          <button
            onClick={closeModal}
            class="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        {/* Scrollable Modal Content Body */}
        <div class="p-5 overflow-y-auto scrollbar-thin space-y-5 flex-1">
          <Show when={error()}>
            <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
              {error()}
            </div>
          </Show>

          {/* Mode Selector Tabs */}
          <div class="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => setAddMode("http")}
              class={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                addMode() === "http"
                  ? "bg-indigo-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <span class="inline-flex">{Icons.globe("w-3.5 h-3.5")}</span>{" "}
              <span>HTTP/HTTPS</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode("torrent")}
              class={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                addMode() === "torrent"
                  ? "bg-indigo-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <span class="inline-flex">{Icons.magnet("w-3.5 h-3.5")}</span> <span>Magnet</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode("file")}
              class={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                addMode() === "file"
                  ? "bg-indigo-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <span class="inline-flex">{Icons.folder("w-3.5 h-3.5")}</span> <span>.torrent</span>
            </button>
          </div>

          {/* Mode 1: HTTP/HTTPS */}
          <Show when={addMode() === "http"}>
            <div class="space-y-4">
              <div>
                <div class="flex justify-between items-center mb-1.5">
                  <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Download URLs (One or Multiple — 1 per line)
                  </label>
                  <div class="flex items-center gap-2">
                    <span class="text-[10px] text-indigo-400 font-mono font-bold bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
                      {urlLinesCount()} {urlLinesCount() === 1 ? "link" : "links"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleResolveUrl()}
                      disabled={resolvingUrl() || urlLinesCount() === 0}
                      class="px-2.5 py-0.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 text-[10px] font-bold flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <span class="inline-flex">
                        {resolvingUrl()
                          ? Icons.hourglass("w-3 h-3 animate-spin")
                          : Icons.search("w-3 h-3")}
                      </span>
                      <span>{resolvingUrl() ? "Probing..." : "Grab File Info"}</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={urlInput()}
                  onInput={(e) => {
                    setUrlInput(e.currentTarget.value);
                    setResolvedList([]);
                  }}
                  placeholder={
                    "https://example.com/file.zip\nhttps://www.xvideos.com/video...\nhttps://www.pornhub.com/view_video.php?viewkey=..."
                  }
                  class="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:border-indigo-500 outline-none resize-y"
                />
                <p class="text-[10px] text-slate-400 mt-1 flex items-center gap-1 flex-wrap">
                  <span class="text-indigo-400 font-bold inline-flex items-center gap-1">
                    {Icons.film("w-3 h-3")} yt-dlp Extractors:
                  </span>
                  <span>
                    YouTube, TikTok, X/Twitter, Instagram, Facebook, Reddit, Vimeo, Dailymotion,
                    Twitch, Pornhub, XVideos, XNXX, xHamster, SpankBang & HLS (.m3u8)
                  </span>
                </p>
              </div>

              {/* Pre-flight Resolved Resource / Adult Video Card */}
              <Show when={resolvedList().length > 0}>
                {(() => {
                  const verifiedCount = () => resolvedList().filter((r) => !r.error).length;
                  const failedCount = () => resolvedList().filter((r) => Boolean(r.error)).length;
                  const totalSize = () =>
                    resolvedList().reduce((acc, r) => acc + (r.error ? 0 : r.size || 0), 0);
                  return (
                    <div class="p-3.5 rounded-xl bg-slate-900/80 border border-indigo-500/30 space-y-3">
                      <div class="flex items-center justify-between gap-2 text-[11px] font-bold flex-wrap">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="text-emerald-400 flex items-center gap-1.5">
                            <span class="inline-flex">{Icons.check("w-3.5 h-3.5")}</span>
                            <span>
                              VERIFIED {verifiedCount()} {verifiedCount() === 1 ? "ITEM" : "ITEMS"}
                            </span>
                          </span>
                          <Show when={failedCount() > 0}>
                            <span class="px-1.5 py-0.5 rounded text-[10px] bg-rose-500/15 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1">
                              {Icons.alertTriangle("w-3 h-3")}
                              <span>{failedCount()} FAILED</span>
                            </span>
                          </Show>
                        </div>
                        <span class="text-slate-400 font-mono text-[10px]">
                          TOTAL: {totalSize() > 0 ? formatBytes(totalSize()) : "—"}
                        </span>
                      </div>

                      <div class="space-y-2.5 max-h-56 overflow-y-auto scrollbar-thin pr-1">
                        <For each={resolvedList()}>
                          {(resItem, idx) => {
                            const isPlaylist =
                              Array.isArray(resItem.playlistUrls) &&
                              resItem.playlistUrls.length > 0;
                            return (
                              <div
                                class={`p-2.5 rounded-lg border space-y-2 ${
                                  resItem.error
                                    ? "bg-rose-950/20 border-rose-500/30"
                                    : "bg-slate-950/60 border-slate-800/80"
                                }`}
                              >
                                <div class="flex items-start gap-2.5">
                                  <Show when={resItem.thumbnail}>
                                    <img
                                      src={resItem.thumbnail}
                                      class="w-14 h-10 object-cover rounded border border-slate-800 shrink-0 bg-slate-900"
                                      alt="thumbnail"
                                    />
                                  </Show>
                                  <div class="min-w-0 flex-1">
                                    <div class="flex items-center gap-1.5 flex-wrap">
                                      <Show when={resItem.error}>
                                        <span class="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1">
                                          {Icons.alertTriangle("w-2.5 h-2.5")}
                                          <span>Probe Failed</span>
                                        </span>
                                      </Show>
                                      <Show when={!resItem.error}>
                                        <Show when={resItem.extractor}>
                                          <span class="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                            {resItem.extractor}
                                          </span>
                                        </Show>
                                        <span class="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                          {getResolvedBadgeLabel(resItem)}
                                        </span>
                                        <Show when={resItem.isHls}>
                                          <span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 inline-flex items-center gap-1">
                                            {Icons.zap("w-2.5 h-2.5")}
                                            <span>Multi-Seg</span>
                                          </span>
                                        </Show>
                                        <Show when={(resItem.size || 0) > 0}>
                                          <span class="text-[10px] font-mono text-slate-400">
                                            {formatBytes(resItem.size)}
                                          </span>
                                        </Show>
                                      </Show>
                                    </div>
                                    <div
                                      class="text-xs font-semibold text-slate-200 truncate mt-1"
                                      title={resItem.title || resItem.name || resItem.url}
                                    >
                                      {resItem.title || resItem.name || resItem.url || "Download Item"}
                                    </div>
                                    <Show when={resItem.error}>
                                      <div class="text-[11px] font-mono text-rose-300 break-words mt-1">
                                        {resItem.error}
                                      </div>
                                    </Show>
                                  </div>
                                </div>

                                <Show when={isPlaylist}>
                                  <button
                                    type="button"
                                    onClick={() => handleExpandPlaylist(resItem)}
                                    class="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow cursor-pointer"
                                  >
                                    <span class="inline-flex">{Icons.fileText("w-3.5 h-3.5")}</span>
                                    <span>
                                      Expand {resItem.playlistUrls?.length} Videos to Queue
                                    </span>
                                  </button>
                                </Show>

                                <Show when={Array.isArray(resItem.formats) && resItem.formats.length > 0}>
                                  <div class="flex items-center gap-2 pt-1">
                                    <span class="text-[10px] font-bold text-slate-400 shrink-0">
                                      SELECT VIDEO QUALITY:
                                    </span>
                                    <select
                                      value={resItem.selectedFormatId}
                                      onChange={(e) =>
                                        handleSelectResolvedFormat(idx(), e.currentTarget.value)
                                      }
                                      class="flex-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-amber-300 outline-none"
                                    >
                                      <For each={resItem.formats || []}>
                                        {(fmt) => (
                                          <option
                                            value={fmt.formatId}
                                            selected={fmt.formatId === resItem.selectedFormatId}
                                          >
                                            {fmt.quality || fmt.formatId}
                                            {fmt.protocol === "m3u8_native"
                                              ? " (HLS → MP4)"
                                              : " (HTTP Direct)"}
                                            {(fmt.size || 0) > 0 ? ` — ${formatBytes(fmt.size)}` : ""}
                                          </option>
                                        )}
                                      </For>
                                    </select>
                                  </div>
                                </Show>
                              </div>
                            );
                          }}
                        </For>
                      </div>
                    </div>
                  );
                })()}
              </Show>

              {/* Connection Splitting Preset (8x-32x) */}
              <div>
                <div class="flex justify-between items-center mb-1.5">
                  <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Max Connections (Dynamic Split)
                  </label>
                  <span class="text-[10px] text-slate-500">
                    Fast workers dynamically split slow segments
                  </span>
                </div>
                <div class="grid grid-cols-5 gap-2">
                  <For each={CONNECTION_PRESETS}>
                    {(cnt) => (
                      <button
                        type="button"
                        onClick={() => setConnections(cnt)}
                        class={`py-2 rounded-xl text-xs font-mono font-bold transition-all ${
                          connections() === cnt
                            ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                            : "bg-slate-900 hover:bg-slate-800 text-slate-400 border border-slate-800"
                        }`}
                      >
                        {cnt}x
                      </button>
                    )}
                  </For>
                </div>
              </div>

              {/* Advanced HTTP Headers Accordion */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvancedHeaders(!showAdvancedHeaders())}
                  class="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <svg
                    class={`w-3 h-3 transition-transform ${showAdvancedHeaders() ? "rotate-90" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                  <span>Custom HTTP Headers (Referer / Cookie / User-Agent)</span>
                </button>

                <Show when={showAdvancedHeaders()}>
                  <div class="space-y-2.5 mt-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
                    <div>
                      <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Referer Header
                      </label>
                      <input
                        type="text"
                        value={refererHeader()}
                        onInput={(e) => setRefererHeader(e.currentTarget.value)}
                        placeholder="https://..."
                        class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Cookie Header
                      </label>
                      <input
                        type="text"
                        value={cookieHeader()}
                        onInput={(e) => setCookieHeader(e.currentTarget.value)}
                        placeholder="name=value; session_id=..."
                        class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        User-Agent Header
                      </label>
                      <input
                        type="text"
                        value={userAgentHeader()}
                        onInput={(e) => setUserAgentHeader(e.currentTarget.value)}
                        placeholder="Mozilla/5.0 (Windows NT 10.0; Win64; x64)..."
                        class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono"
                      />
                    </div>
                  </div>
                </Show>
              </div>
            </div>
          </Show>

          {/* Mode 2: BitTorrent Magnet */}
          <Show when={addMode() === "torrent"}>
            <div class="space-y-4">
              <div>
                <div class="flex justify-between items-center mb-1.5">
                  <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Magnet Links (One or Multiple — 1 per line)
                  </label>
                  <div class="flex items-center gap-2">
                    <span class="text-[10px] text-indigo-400 font-mono font-bold bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
                      {magnetLinesCount()} {magnetLinesCount() === 1 ? "magnet" : "magnets"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRefreshTrackers()}
                      disabled={syncingTrackers()}
                      class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span class="inline-flex">
                        {syncingTrackers()
                          ? Icons.hourglass("w-3 h-3 animate-spin")
                          : Icons.antenna("w-3 h-3")}
                      </span>
                      <span>Sync Trackers ({trackerCount()})</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={magnetInput()}
                  onInput={(e) => setMagnetInput(e.currentTarget.value)}
                  placeholder={"magnet:?xt=urn:btih:...\nmagnet:?xt=urn:btih:..."}
                  class="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:border-indigo-500 outline-none resize-y"
                />
                <p class="text-[10px] text-slate-500 mt-1">
                  Embedded BitTorrent engine with DHT, fast peer discovery, and public tracker
                  re-announcing.
                </p>
              </div>
            </div>
          </Show>

          {/* Mode 3: .torrent Files */}
          <Show when={addMode() === "file"}>
            <div class="space-y-4">
              <div>
                <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Upload .torrent File(s)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".torrent"
                  multiple
                  onChange={(e) => setSelectedFiles(Array.from(e.currentTarget.files || []))}
                  class="hidden"
                />
                <div
                  onClick={() => fileInputRef && fileInputRef.click()}
                  class="border-2 border-dashed border-slate-700/80 hover:border-indigo-500/60 rounded-2xl p-6 text-center cursor-pointer transition-all bg-slate-900/30 hover:bg-slate-900/60"
                >
                  <div class="flex justify-center mb-2 text-indigo-400">{Icons.folder("w-8 h-8")}</div>
                  <div class="text-xs font-semibold text-slate-200">
                    Click to select one or multiple .torrent files
                  </div>
                  <div class="text-[10px] text-slate-500 mt-1">
                    Supports multiple torrent batch queueing with full file tree inspection
                  </div>
                </div>

                <Show when={selectedFiles().length > 0}>
                  <div class="mt-2.5 space-y-1.5 max-h-36 overflow-y-auto pr-1 scrollbar-thin">
                    <For each={selectedFiles()}>
                      {(file, i) => (
                        <div class="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-slate-800 text-xs">
                          <div class="flex items-center gap-2 truncate">
                            <span class="inline-flex">
                              {Icons.magnet("w-3.5 h-3.5 text-purple-400")}
                            </span>
                            <span class="font-medium text-slate-200 truncate">{file.name}</span>
                            <span class="text-[10px] text-slate-500 font-mono">
                              ({formatBytes(file.size)})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedFiles(selectedFiles().filter((_, idx) => idx !== i()))
                            }
                            class="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                          >
                            {Icons.close("w-3.5 h-3.5")}
                          </button>
                        </div>
                      )}
                    </For>
                  </div>
                </Show>
              </div>
            </div>
          </Show>

          {/* Common: Custom File / Folder Name (Single task) */}
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Custom File Name (Optional)
            </label>
            <input
              type="text"
              value={customName()}
              onInput={(e) => setCustomName(e.currentTarget.value)}
              placeholder="e.g. MyFavoriteVideo.mp4"
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs focus:border-indigo-500 outline-none"
            />
          </div>

          {/* Delete local file after upload option */}
          <label class="flex items-center gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 hover:border-slate-700/80 transition-colors cursor-pointer select-none">
            <input
              type="checkbox"
              checked={deleteAfterUpload()}
              onChange={(e) => setDeleteAfterUpload(e.currentTarget.checked)}
              class="w-4 h-4 rounded text-indigo-600 bg-slate-800 border-slate-700 focus:ring-indigo-500 cursor-pointer shrink-0"
            />
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-semibold text-white">
                Delete local file after upload completed
              </span>
              <span class="text-[10px] text-slate-400">
                Automatically removes file from local disk once all target cloud uploads finish
              </span>
            </div>
          </label>
        </div>

        {/* Modal Sticky Footer (Always Visible, Never Moves) */}
        <div class="px-5 py-4 border-t border-slate-800 bg-[#0D1424] flex gap-3 shrink-0">
          <button
            onClick={() => void handleAddDownload()}
            disabled={loading()}
            class="flex-1 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all disabled:opacity-40"
          >
            {loading()
              ? "Submitting..."
              : addMode() === "http" && urlLinesCount() > 1
                ? `Start ${urlLinesCount()} Downloads`
                : addMode() === "torrent" && magnetLinesCount() > 1
                  ? `Add ${magnetLinesCount()} Magnets`
                  : addMode() === "file" && selectedFiles().length > 1
                    ? `Add ${selectedFiles().length} Torrents`
                    : "Start Download"}
          </button>
          <button
            onClick={closeModal}
            class="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>

      <Show when={redownloadPrompt()}>
        {(prompt) => (
          <div
            class="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn"
            onClick={(e) => {
              if (e.target === e.currentTarget && !loading()) handleCancelRedownload();
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              class="bg-[#0D1424] border border-amber-500/40 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                <div class="flex items-center gap-2.5">
                  <div class="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                    {Icons.alertTriangle("w-4 h-4")}
                  </div>
                  <div>
                    <h3 class="text-sm font-bold text-white">File Already Exists on Disk</h3>
                    <p class="text-[11px] text-slate-400">
                      {prompt().existing.length === 1
                        ? "This download is already completed and still on disk."
                        : `${prompt().existing.length} files are already completed and still on disk.`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loading()}
                  onClick={handleCancelRedownload}
                  class="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                >
                  {Icons.close("w-4 h-4")}
                </button>
              </div>

              <div class="p-5 space-y-3">
                <p class="text-xs text-slate-300 leading-relaxed">
                  Do you want to overwrite the existing{" "}
                  {prompt().existing.length === 1 ? "file" : "files"} and download again?
                </p>

                <div class="space-y-2 max-h-48 overflow-y-auto scrollbar-thin pr-1">
                  <For each={prompt().existing}>
                    {(item) => (
                      <div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex items-center gap-2 min-w-0">
                            <span class="text-amber-400 shrink-0">{Icons.file("w-3.5 h-3.5")}</span>
                            <span class="text-xs font-semibold text-white truncate" title={item.name}>
                              {item.name}
                            </span>
                          </div>
                          <Show when={(item.fileSize || 0) > 0}>
                            <span class="text-[10px] font-mono text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-md shrink-0">
                              {formatBytes(item.fileSize)}
                            </span>
                          </Show>
                        </div>
                        <Show when={item.filePath}>
                          <div
                            class="text-[10px] font-mono text-slate-500 truncate"
                            title={item.filePath}
                          >
                            {item.filePath}
                          </div>
                        </Show>
                      </div>
                    )}
                  </For>
                </div>

                <Show when={prompt().createdCount > 0}>
                  <div class="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-[11px] text-indigo-300">
                    {prompt().createdCount} other new download
                    {prompt().createdCount === 1 ? "" : "s"} in your batch already started.
                  </div>
                </Show>
              </div>

              <div class="px-5 py-3.5 border-t border-slate-800 bg-slate-950/40 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={loading()}
                  onClick={handleCancelRedownload}
                  class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                >
                  Keep Existing
                </button>
                <button
                  type="button"
                  disabled={loading()}
                  onClick={() => void handleConfirmRedownload()}
                  class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <span class="inline-flex">
                    {Icons.refresh(`w-3.5 h-3.5 ${loading() ? "animate-spin" : ""}`)}
                  </span>
                  <span>{loading() ? "Re-downloading..." : "Re-download"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
