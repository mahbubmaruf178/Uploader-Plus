import { For, Show, createEffect, createSignal, on, onCleanup, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import {
  selectedTaskIdSignal,
  selectedTaskComputed,
  torrentDetailsRefreshSignal,
  handlePause,
  handleResume,
  openDeleteModal,
  openRefreshUrlModal,
  handleTorrentAction,
  handleSetFilePriority,
  showNotification,
} from "../signals";
import {
  formatBytes,
  formatSpeed,
  formatETA,
  classifyClientSide,
  isDownloadingStatus,
  canPauseDownload,
  canResumeDownload,
} from "../helpers";
import { StatusBadge } from "./StatusBadge";

interface SegmentInfo {
  id?: string;
  index: number;
  startOffset?: number;
  endOffset?: number;
  currentOffset?: number;
  completed?: boolean;
  retryCount?: number;
  downloaded?: number;
  total?: number;
  speed?: number;
}

interface TorrentFileInfo {
  index: number;
  name: string;
  size?: number;
  length?: number;
  completed?: number;
  bytesCompleted?: number;
  progress?: number;
  priority: string | number;
}

interface TorrentPeerInfo {
  ip?: string;
  addr?: string;
  client?: string;
  progress?: number;
  isSeeder?: boolean;
  downloadSpeed?: number;
  uploadSpeed?: number;
}

function normalizeTorrentPriority(priority?: string | number | null): "skip" | "normal" | "high" {
  const val = String(priority ?? "normal").toLowerCase().trim();
  if (val === "skip" || val === "none" || val === "0") return "skip";
  if (val === "high" || val === "max" || val === "2") return "high";
  return "normal";
}

interface TorrentDetails {
  files: TorrentFileInfo[];
  peers: TorrentPeerInfo[];
  trackers: string[];
  numPieces: number;
  pieceLength: number;
  sequential: boolean;
  firstLastPriority: boolean;
}

const EMPTY_BT_DETAILS: TorrentDetails = {
  files: [],
  peers: [],
  trackers: [],
  numPieces: 0,
  pieceLength: 0,
  sequential: false,
  firstLastPriority: true,
};

const ACTIVE_POLL_STATUSES = new Set([
  "DOWNLOADING",
  "STARTING",
  "RESUMING",
  "SEEDING",
  "METADATA",
  "CHECKING",
  "QUEUED",
]);

export function TaskInspector(): JSX.Element {
  const [segments, setSegments] = createSignal<SegmentInfo[]>([]);
  const [inspectorTab, setInspectorTab] = createSignal<"general" | "files" | "peers" | "trackers">(
    "general"
  );
  const [btDetails, setBtDetails] = createSignal<TorrentDetails>(EMPTY_BT_DETAILS);
  const [customTrackerInput, setCustomTrackerInput] = createSignal("");

  createEffect(
    on(
      () => selectedTaskComputed.value?.id,
      () => {
        setInspectorTab("general");
      }
    )
  );

  // Poll HTTP segments for dynamic work-stealing visualizer
  createEffect(
    on(
      () =>
        [
          selectedTaskComputed.value?.id,
          selectedTaskComputed.value?.status,
          selectedTaskComputed.value?.engine,
        ] as const,
      ([taskId, status, engine]) => {
        if (!taskId || engine !== "HTTP") {
          setSegments([]);
          return;
        }
        let active = true;
        let inFlight = false;
        const loadSegs = async () => {
          if (inFlight || !ws.socket || ws.socket.readyState !== WebSocket.OPEN) return;
          inFlight = true;
          try {
            const res = await ws.request("download/segments", { id: taskId });
            if (active && res && Array.isArray(res.segments)) {
              setSegments(res.segments);
            }
          } catch (_) {
            // ignore transient polling errors
          } finally {
            inFlight = false;
          }
        };
        void loadSegs();
        const shouldPoll = Boolean(status && ACTIVE_POLL_STATUSES.has(status.toUpperCase()));
        const timer = shouldPoll ? setInterval(() => void loadSegs(), 2000) : null;
        onCleanup(() => {
          active = false;
          if (timer !== null) clearInterval(timer);
        });
      }
    )
  );

  const fetchBtDetailsNow = async (taskId: string) => {
    if (!taskId || !ws.socket || ws.socket.readyState !== WebSocket.OPEN) return;
    try {
      const res = await ws.request("download/torrent_details", { id: taskId });
      if (selectedTaskComputed.value?.id === taskId && res && res.status === "ok" && res.details) {
        setBtDetails({ ...EMPTY_BT_DETAILS, ...res.details });
      }
    } catch (_) {
      // ignore transient errors
    }
  };

  // Poll Torrent details (Files, Peers, Trackers, Piece info) for the torrent inspector
  createEffect(
    on(
      () =>
        [
          selectedTaskComputed.value?.id,
          selectedTaskComputed.value?.status,
          selectedTaskComputed.value?.engine,
        ] as const,
      ([taskId, status, engine]) => {
        setBtDetails(EMPTY_BT_DETAILS);
        if (!taskId || engine !== "TORRENT") {
          return;
        }
        let active = true;
        let inFlight = false;
        const loadBtDetails = async () => {
          if (inFlight || !ws.socket || ws.socket.readyState !== WebSocket.OPEN) return;
          inFlight = true;
          try {
            const res = await ws.request("download/torrent_details", { id: taskId });
            if (active && res && res.status === "ok" && res.details) {
              setBtDetails({ ...EMPTY_BT_DETAILS, ...res.details });
            }
          } catch (_) {
            // ignore transient polling errors
          } finally {
            inFlight = false;
          }
        };
        void loadBtDetails();
        const shouldPoll = Boolean(status && ACTIVE_POLL_STATUSES.has(status.toUpperCase()));
        const timer = shouldPoll ? setInterval(() => void loadBtDetails(), 2000) : null;
        onCleanup(() => {
          active = false;
          if (timer !== null) clearInterval(timer);
        });
      }
    )
  );

  // Immediately re-fetch torrent details when a torrent action or file priority changes (even when paused)
  createEffect(
    on(
      () => torrentDetailsRefreshSignal.value,
      () => {
        const current = selectedTaskComputed.value;
        if (current && current.engine === "TORRENT") {
          void fetchBtDetailsNow(current.id);
        }
      },
      { defer: true }
    )
  );

  const copyText = (text: string | undefined, label: string) => {
    if (!text) return;
    void navigator.clipboard.writeText(text);
    showNotification(`${label} copied to clipboard!`);
  };

  const applyTorrentAction = async (taskId: string, action: string, trackerText = "") => {
    const ok = await handleTorrentAction(taskId, action, trackerText);
    if (ok) {
      await fetchBtDetailsNow(taskId);
    }
  };

  const handleAddCustomTrackers = async (taskId: string) => {
    if (!customTrackerInput().trim()) return;
    await applyTorrentAction(taskId, "add_trackers", customTrackerInput());
    setCustomTrackerInput("");
  };

  return (
    <Show when={selectedTaskComputed.value}>
      {(task) => {
        const cat = () => classifyClientSide(task());
        const ratio = () =>
          (task().downloaded || 0) > 0
            ? ((task().uploaded || 0) / (task().downloaded || 1)).toFixed(2)
            : "0.00";
        const isDownloading = () => isDownloadingStatus(task().status);
        const canPause = () => canPauseDownload(task().status);
        const canResume = () => canResumeDownload(task().status);
        const isCompleted = () => task().status === "COMPLETED";
        const sourceLink = () => task().magnet || task().url;
        const sourceLinkLabel = () =>
          task().magnet
            ? "Magnet URI"
            : task().engine === "TORRENT"
              ? "Torrent File"
              : "Download URL";

        const torrentTabs = () =>
          [
            { id: "general" as const, label: "General" },
            { id: "files" as const, label: `Files (${btDetails().files ? btDetails().files.length : 0})` },
            { id: "peers" as const, label: `Peers (${btDetails().peers ? btDetails().peers.length : 0})` },
            {
              id: "trackers" as const,
              label: `Trackers (${btDetails().trackers ? btDetails().trackers.length : 0})`,
            },
          ];

        return (
          <>
            {/* Mobile Backdrop */}
            <div
              class="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
              onClick={() => {
                selectedTaskIdSignal.value = null;
              }}
            />

            <aside class="fixed inset-y-0 right-0 z-50 w-full sm:w-[400px] lg:static lg:z-auto lg:w-[380px] xl:w-[420px] bg-[#0B0F19] border-l border-slate-800 flex flex-col h-full shrink-0 select-none animate-slideLeft shadow-2xl lg:shadow-none">
              {/* Drawer Header */}
              <div class="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="text-indigo-400 font-bold inline-flex">
                    {task().engine === "TORRENT" ? Icons.magnet("w-4 h-4") : Icons.zap("w-4 h-4")}
                  </span>
                  <h2 class="text-sm font-bold text-slate-200">
                    {task().engine === "TORRENT" ? "Torrent Inspector" : "Segment Inspector"}
                  </h2>
                </div>
                <button
                  onClick={() => {
                    selectedTaskIdSignal.value = null;
                  }}
                  class="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Close Inspector"
                >
                  {Icons.close("w-4 h-4")}
                </button>
              </div>

              {/* Torrent Inspector Tabs */}
              <Show when={task().engine === "TORRENT"}>
                <div class="px-5 pt-3 border-b border-slate-800 flex items-center gap-1 bg-[#0D1424]/60">
                  <For each={torrentTabs()}>
                    {(tb) => (
                      <button
                        onClick={() => setInspectorTab(tb.id)}
                        class={`px-3 py-1.5 text-xs font-bold rounded-t-lg transition-colors border-b-2 cursor-pointer ${
                          inspectorTab() === tb.id
                            ? "border-indigo-500 text-indigo-400 bg-indigo-500/10"
                            : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                        }`}
                      >
                        {tb.label}
                      </button>
                    )}
                  </For>
                </div>
              </Show>

              {/* Scrollable Inspector Content Body */}
              <div class="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 scrollbar-thin">
                {/* Task Title & Badges */}
                <div class="space-y-1.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span
                      class={`px-2 py-0.5 rounded text-[9px] font-bold uppercase flex items-center gap-1 ${
                        task().engine === "TORRENT"
                          ? "bg-purple-500/15 text-purple-300 border border-purple-500/30"
                          : "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                      }`}
                    >
                      <span class="inline-flex">
                        {task().engine === "TORRENT"
                          ? Icons.magnet("w-3 h-3")
                          : Icons.zap("w-3 h-3")}
                      </span>
                      <span>{task().engine}</span>
                    </span>
                    <span class="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-300 border border-slate-700/60">
                      {cat()}
                    </span>
                    <Show when={(task().acceptRange ?? task().resumeSupported) && task().engine === "HTTP"}>
                      <span class="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        RESUME SUPPORTED
                      </span>
                    </Show>
                    <StatusBadge status={task().status} />
                  </div>
                  <h3 class="font-bold text-slate-200 text-sm break-all leading-snug pt-1">
                    {task().name}
                  </h3>
                </div>

                {/* TAB 1: GENERAL (Both HTTP & TORRENT) */}
                <Show when={inspectorTab() === "general"}>
                  <div class="space-y-4">
                    {/* Progress Card */}
                    <div class="bg-slate-950/60 border border-slate-800/80 p-4 rounded-2xl space-y-3 shadow-inner">
                      <div class="flex justify-between items-center text-xs font-semibold">
                        <span class="text-slate-400">Transfer Progress</span>
                        <span class="text-emerald-400 font-bold font-mono">
                          {((task().progress || 0) * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div class="h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                        <div
                          class="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 rounded-full transition-all duration-300"
                          style={{ width: `${(task().progress || 0) * 100}%` }}
                        />
                      </div>
                      <div class="grid grid-cols-2 gap-2 text-[10px] text-slate-400 font-medium font-mono pt-1">
                        <div>
                          TOTAL:{" "}
                          <span class="text-slate-200 font-bold">
                            {formatBytes(task().total || task().size)}
                          </span>
                        </div>
                        <div>
                          DONE:{" "}
                          <span class="text-slate-200 font-bold">
                            {formatBytes(task().downloaded || 0)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Speed & ETA Grid */}
                    <div class="grid grid-cols-2 gap-3">
                      <div class="bg-[#0D1424]/60 border border-slate-800/80 p-3 rounded-xl flex flex-col justify-between">
                        <span class="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                          Download Speed
                        </span>
                        <span class="text-xs font-extrabold text-emerald-400 font-mono mt-1">
                          ↓ {formatSpeed(task().speedDl || 0)}
                        </span>
                      </div>
                      <div class="bg-[#0D1424]/60 border border-slate-800/80 p-3 rounded-xl flex flex-col justify-between">
                        <span class="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                          Estimated Time (ETA)
                        </span>
                        <span class="text-xs font-extrabold text-indigo-400 font-mono mt-1">
                          {isDownloading() && (task().eta || 0) > 0 ? formatETA(task().eta) : "—"}
                        </span>
                      </div>
                    </div>

                    <Show when={task().status === "FAILED" && task().error}>
                      <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1">
                        <div class="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-rose-400">
                          {Icons.alertTriangle("w-3.5 h-3.5 shrink-0")}
                          <span>Failure Reason</span>
                        </div>
                        <p class="text-[11px] font-mono break-words">{task().error}</p>
                      </div>
                    </Show>

                    {/* Torrent Telemetry & Quick Controls */}
                    <Show when={task().engine === "TORRENT"}>
                      <div class="space-y-3">
                        <div class="grid grid-cols-3 gap-2">
                          <div class="bg-slate-900/60 border border-slate-800/80 p-2.5 rounded-xl">
                            <span class="text-[9px] font-bold text-slate-500 uppercase">Seeders</span>
                            <div class="text-xs font-extrabold text-emerald-400 font-mono mt-0.5">
                              {task().seeders || 0}
                            </div>
                          </div>
                          <div class="bg-slate-900/60 border border-slate-800/80 p-2.5 rounded-xl">
                            <span class="text-[9px] font-bold text-slate-500 uppercase">Peers</span>
                            <div class="text-xs font-extrabold text-cyan-400 font-mono mt-0.5">
                              {task().peersConnected || 0}/{task().peersTotal || 0}
                            </div>
                          </div>
                          <div class="bg-slate-900/60 border border-slate-800/80 p-2.5 rounded-xl">
                            <span class="text-[9px] font-bold text-slate-500 uppercase">Ratio</span>
                            <div class="text-xs font-extrabold text-purple-400 font-mono mt-0.5">
                              {ratio()}
                            </div>
                          </div>
                        </div>

                        <div class="bg-slate-900/60 border border-slate-800/80 p-3 rounded-xl space-y-1.5 text-xs font-mono">
                          <div class="flex justify-between text-slate-400 text-[11px]">
                            <span>Pieces:</span>
                            <span class="text-slate-200 font-bold">
                              {btDetails().numPieces || "Fetching..."} ×{" "}
                              {formatBytes(btDetails().pieceLength || 0)}
                            </span>
                          </div>
                          <div class="flex justify-between text-slate-400 text-[11px]">
                            <span>Uploaded:</span>
                            <span class="text-blue-400 font-bold">
                              {formatBytes(task().uploaded || 0)}
                            </span>
                          </div>
                          <div class="flex justify-between text-slate-400 text-[11px]">
                            <span>Upload Speed:</span>
                            <span class="text-blue-400 font-bold">
                              ↑ {formatSpeed(task().speedUl || 0)}
                            </span>
                          </div>
                          <Show when={task().infoHash}>
                            <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                              <span class="text-slate-500 text-[10px] uppercase">Hash:</span>
                              <div class="flex items-center gap-1.5 truncate">
                                <span
                                  class="text-slate-300 text-[10px] truncate max-w-[170px]"
                                  title={task().infoHash}
                                >
                                  {task().infoHash}
                                </span>
                                <button
                                  onClick={() => copyText(task().infoHash, "Torrent Info Hash")}
                                  class="text-slate-400 hover:text-indigo-400 text-[10px] p-0.5 cursor-pointer"
                                  title="Copy Hash"
                                >
                                  {Icons.copy("w-3 h-3")}
                                </button>
                              </div>
                            </div>
                          </Show>
                        </div>

                        {/* Torrent Options & Actions Card */}
                        <div class="bg-[#0D1424] border border-slate-800/80 p-3.5 rounded-2xl space-y-2.5">
                          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            Torrent Dynamic Settings
                          </div>

                          <div class="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-slate-800">
                            <div class="flex flex-col">
                              <span class="text-xs font-semibold text-slate-200">
                                Sequential Download
                              </span>
                              <span class="text-[10px] text-slate-400">
                                Download pieces in order (Ideal for streaming video)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void applyTorrentAction(task().id, "toggle_sequential")}
                              class={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                                btDetails().sequential
                                  ? "bg-indigo-600 text-white"
                                  : "bg-slate-800 text-slate-400 hover:text-white"
                              }`}
                            >
                              {btDetails().sequential ? "ON" : "OFF"}
                            </button>
                          </div>

                          <div class="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-slate-800">
                            <div class="flex flex-col">
                              <span class="text-xs font-semibold text-slate-200">
                                First / Last Piece Priority
                              </span>
                              <span class="text-[10px] text-slate-400">
                                Prioritize header & trailer chunks for media preview
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void applyTorrentAction(task().id, "toggle_first_last")}
                              class={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                                btDetails().firstLastPriority
                                  ? "bg-indigo-600 text-white"
                                  : "bg-slate-800 text-slate-400 hover:text-white"
                              }`}
                            >
                              {btDetails().firstLastPriority ? "ON" : "OFF"}
                            </button>
                          </div>

                          <div class="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => void applyTorrentAction(task().id, "recheck")}
                              class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {Icons.search("w-3.5 h-3.5")}
                              <span>Force Recheck</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void applyTorrentAction(task().id, "reannounce")}
                              class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {Icons.antenna("w-3.5 h-3.5")}
                              <span>Reannounce</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </Show>

                    {/* HTTP Dynamic Segments & Work-Stealing Visualizer */}
                    <Show when={task().engine === "HTTP"}>
                      <div class="space-y-3">
                        <div class="flex items-center justify-between text-xs font-semibold">
                          <span class="text-slate-400 flex items-center gap-1.5">
                            <span class="inline-flex">{Icons.zap("w-3.5 h-3.5")}</span>
                            <span>Parallel Segments</span>
                            <span class="px-1.5 py-0.2 rounded text-[9px] font-mono bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                              {task().connections || 8}x Multi-Split
                            </span>
                          </span>
                          <span class="text-slate-500 font-mono text-[10px]">
                            {segments().length > 0 ? `${segments().length} active workers` : "Auto-Split"}
                          </span>
                        </div>

                        <div class="bg-slate-950/60 border border-slate-800/80 p-3 rounded-2xl space-y-2.5 shadow-inner">
                          <Show
                            when={segments().length > 0}
                            fallback={
                              <div class="text-[11px] text-slate-500 text-center py-2 font-mono">
                                {task().status === "DOWNLOADING"
                                  ? "Connecting workers to remote HTTP byte-ranges..."
                                  : "Paused / Inactive"}
                              </div>
                            }
                          >
                            <For each={segments()}>
                              {(seg) => {
                                const segMetrics = () => {
                                  const hasOffsets =
                                    typeof seg.startOffset === "number" &&
                                    typeof seg.endOffset === "number" &&
                                    seg.endOffset >= seg.startOffset &&
                                    seg.endOffset > 0;
                                  const total =
                                    typeof seg.total === "number" && seg.total > 0
                                      ? seg.total
                                      : hasOffsets
                                        ? seg.endOffset! - seg.startOffset! + 1
                                        : 0;
                                  const rawDownloaded =
                                    typeof seg.downloaded === "number"
                                      ? seg.downloaded
                                      : seg.completed
                                        ? total
                                        : hasOffsets
                                          ? (seg.currentOffset ?? seg.startOffset!) -
                                            seg.startOffset!
                                          : 0;
                                  const downloaded =
                                    total > 0
                                      ? Math.min(total, Math.max(0, rawDownloaded))
                                      : Math.max(0, rawDownloaded);
                                  const progress = seg.completed
                                    ? 100
                                    : total > 0
                                      ? Math.min(100, (downloaded / total) * 100)
                                      : 0;
                                  return { total, downloaded, progress };
                                };
                                return (
                                  <div class="space-y-0.5">
                                    <div class="flex justify-between items-center gap-2 text-[9px] font-mono text-slate-400">
                                      <span class="text-slate-300 font-bold flex items-center gap-1">
                                        <span>Worker #{seg.index + 1}</span>
                                        <Show when={(seg.retryCount || 0) > 0}>
                                          <span class="text-amber-400">
                                            (retry {seg.retryCount})
                                          </span>
                                        </Show>
                                      </span>
                                      <span class="text-cyan-400">
                                        {formatBytes(segMetrics().downloaded)} /{" "}
                                        {segMetrics().total > 0
                                          ? formatBytes(segMetrics().total)
                                          : "—"}
                                      </span>
                                      <span
                                        class={
                                          seg.completed
                                            ? "text-emerald-400 font-bold"
                                            : "text-slate-300 font-bold"
                                        }
                                      >
                                        {segMetrics().progress.toFixed(1)}%
                                      </span>
                                    </div>
                                    <div class="h-1 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                                      <div
                                        class={`h-full rounded-full transition-all duration-300 ${
                                          seg.completed
                                            ? "bg-emerald-500"
                                            : "bg-gradient-to-r from-cyan-500 to-indigo-500"
                                        }`}
                                        style={{ width: `${segMetrics().progress}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              }}
                            </For>
                          </Show>
                        </div>
                      </div>
                    </Show>

                    {/* Save Path & Source URL */}
                    <div class="space-y-2.5 text-xs">
                      <Show when={task().destination}>
                        <div>
                          <div class="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            <span>Save Destination</span>
                            <button
                              onClick={() => copyText(task().destination, "Destination path")}
                              class="text-indigo-400 hover:text-indigo-300 text-[10px] font-bold"
                            >
                              Copy Path
                            </button>
                          </div>
                          <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 font-mono text-[11px] text-slate-300 break-all select-all">
                            {task().destination}
                          </div>
                        </div>
                      </Show>

                      <Show when={sourceLink()}>
                        <div>
                          <div class="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            <span>{sourceLinkLabel()}</span>
                            <button
                              onClick={() => copyText(sourceLink(), sourceLinkLabel())}
                              class="text-indigo-400 hover:text-indigo-300 text-[10px] font-bold cursor-pointer"
                            >
                              Copy Link
                            </button>
                          </div>
                          <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 font-mono text-[11px] text-slate-300 break-all select-all max-h-24 overflow-y-auto scrollbar-thin">
                            {sourceLink()}
                          </div>
                        </div>
                      </Show>

                      <Show when={task().deleteAfterUpload}>
                        <div class="flex items-center gap-2 p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs">
                          {Icons.clear("w-4 h-4 shrink-0")}
                          <span>Auto-delete local file after upload completed is enabled</span>
                        </div>
                      </Show>
                    </div>

                    {/* Action Buttons at bottom of Inspector */}
                    <div class="pt-2 flex flex-col gap-2">
                      <Show when={canPause() || canResume() || (task().engine === "HTTP" && !isCompleted())}>
                        <div class="flex gap-2">
                          <Show when={canPause()}>
                            <button
                              onClick={() => void handlePause(task().id)}
                              class="flex-1 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {Icons.pause("w-3.5 h-3.5")}
                              <span>Pause Download</span>
                            </button>
                          </Show>

                          <Show when={canResume()}>
                            <button
                              onClick={() => void handleResume(task().id)}
                              class="flex-1 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {Icons.play("w-3.5 h-3.5")}
                              <span>Resume Download</span>
                            </button>
                          </Show>

                          <Show when={task().engine === "HTTP" && !isCompleted()}>
                            <button
                              onClick={() => openRefreshUrlModal(task())}
                              class="py-2.5 px-3 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                              title="Refresh Download Address"
                            >
                              {Icons.refresh("w-3.5 h-3.5")}
                              <span>Refresh URL</span>
                            </button>
                          </Show>
                        </div>
                      </Show>

                      <button
                        onClick={() => openDeleteModal(task())}
                        class="w-full py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-400 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {Icons.trash("w-3.5 h-3.5")}
                        <span>Delete Task...</span>
                      </button>
                    </div>
                  </div>
                </Show>

                {/* TAB 2: TORRENT FILES (Content & Priority Selector) */}
                <Show when={task().engine === "TORRENT" && inspectorTab() === "files"}>
                  <div class="space-y-2.5">
                    <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Torrent Content ({btDetails().files ? btDetails().files.length : 0} files)
                    </div>
                    <Show when={!btDetails().files || btDetails().files.length === 0}>
                      <div class="text-xs text-slate-500 font-mono text-center py-8">
                        Fetching torrent file tree metadata...
                      </div>
                    </Show>
                    <div class="space-y-2 max-h-[60vh] overflow-y-auto pr-1 scrollbar-thin">
                      <For each={btDetails().files || []}>
                        {(file) => {
                          const fileSize = () => file.size ?? file.length ?? 0;
                          const fileDone = () => file.completed ?? file.bytesCompleted ?? 0;
                          const fProgress = () => {
                            if (typeof file.progress === "number" && isFinite(file.progress)) {
                              return Math.min(100, Math.max(0, file.progress));
                            }
                            const size = fileSize();
                            return size > 0 ? Math.min(100, (fileDone() / size) * 100) : 0;
                          };
                          const priorityVal = () => normalizeTorrentPriority(file.priority);
                          return (
                            <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2">
                              <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                  <div
                                    class="text-xs font-semibold text-slate-200 truncate"
                                    title={file.name}
                                  >
                                    {file.name}
                                  </div>
                                  <div class="text-[10px] font-mono text-slate-400 mt-0.5">
                                    {formatBytes(fileDone())} / {formatBytes(fileSize())} (
                                    {fProgress().toFixed(1)}%)
                                  </div>
                                </div>
                                <select
                                  value={priorityVal()}
                                  onChange={(e) => {
                                    const nextPrio = e.currentTarget.value;
                                    void (async () => {
                                      const ok = await handleSetFilePriority(
                                        task().id,
                                        file.index,
                                        nextPrio
                                      );
                                      if (ok) {
                                        await fetchBtDetailsNow(task().id);
                                      }
                                    })();
                                  }}
                                  class="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-300 outline-none"
                                >
                                  <option value="high">High</option>
                                  <option value="normal">Normal</option>
                                  <option value="skip">Do Not Download</option>
                                </select>
                              </div>
                              <div class="h-1 bg-slate-950 rounded-full overflow-hidden">
                                <div
                                  class="h-full bg-gradient-to-r from-purple-500 to-emerald-500 transition-all duration-300"
                                  style={{ width: `${fProgress()}%` }}
                                />
                              </div>
                            </div>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </Show>

                {/* TAB 3: TORRENT PEERS */}
                <Show when={task().engine === "TORRENT" && inspectorTab() === "peers"}>
                  <div class="space-y-2.5">
                    <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Connected Peers ({btDetails().peers ? btDetails().peers.length : 0})
                    </div>
                    <Show when={!btDetails().peers || btDetails().peers.length === 0}>
                      <div class="text-xs text-slate-500 font-mono text-center py-8">
                        Discovering BitTorrent peers via DHT and trackers...
                      </div>
                    </Show>
                    <div class="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1 scrollbar-thin">
                      <For each={btDetails().peers || []}>
                        {(peer) => {
                          const peerAddr = () => peer.ip || peer.addr || "Unknown Peer";
                          const peerProgress = () =>
                            typeof peer.progress === "number" && isFinite(peer.progress)
                              ? Math.min(100, Math.max(0, peer.progress))
                              : 0;
                          return (
                            <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between gap-2 text-xs font-mono">
                              <div class="min-w-0">
                                <div class="text-slate-200 font-bold truncate">{peerAddr()}</div>
                                <div class="text-[10px] text-slate-400 truncate">
                                  {peer.client || "BitTorrent Peer"}
                                </div>
                              </div>
                              <div class="text-right shrink-0 flex flex-col items-end gap-1">
                                <Show
                                  when={peer.isSeeder}
                                  fallback={
                                    <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                                      Peer
                                    </span>
                                  }
                                >
                                  <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                    Seeder
                                  </span>
                                </Show>
                                <div class="text-[10px] text-slate-300 font-bold">
                                  {peerProgress().toFixed(1)}%
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </Show>

                {/* TAB 4: TORRENT TRACKERS */}
                <Show when={task().engine === "TORRENT" && inspectorTab() === "trackers"}>
                  <div class="space-y-3">
                    <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      BitTorrent Trackers ({btDetails().trackers ? btDetails().trackers.length : 0})
                    </div>

                    {/* Add Trackers Form */}
                    <div class="bg-slate-900/60 border border-slate-800/80 p-3 rounded-2xl space-y-2">
                      <label class="block text-[10px] font-bold text-slate-400 uppercase">
                        Add Extra Trackers (one per line)
                      </label>
                      <textarea
                        rows={2}
                        value={customTrackerInput()}
                        onInput={(e) => setCustomTrackerInput(e.currentTarget.value)}
                        placeholder="udp://tracker.opentrackr.org:1337/announce"
                        class="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-200 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddCustomTrackers(task().id)}
                        class="w-full py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                      >
                        + Add Trackers
                      </button>
                    </div>

                    {/* Trackers List */}
                    <div class="space-y-1.5">
                      <div class="text-[10px] font-bold text-slate-500 uppercase">Active Trackers</div>
                      <div class="max-h-64 overflow-y-auto space-y-1 pr-1 scrollbar-thin">
                        <For each={btDetails().trackers || []}>
                          {(tr) => (
                            <div
                              class="px-2.5 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800/80 text-[10px] font-mono text-slate-300 truncate flex items-center gap-1.5"
                              title={tr}
                            >
                              <span class="text-indigo-400 shrink-0">{Icons.antenna("w-3 h-3")}</span>
                              <span class="truncate">{tr}</span>
                            </div>
                          )}
                        </For>
                      </div>
                    </div>
                  </div>
                </Show>
              </div>
            </aside>
          </>
        );
      }}
    </Show>
  );
}
