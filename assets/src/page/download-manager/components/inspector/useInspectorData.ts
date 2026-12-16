import { createEffect, createMemo, createSignal, on, onCleanup, type Accessor, type Setter } from "solid-js";
import ws from "@/lib/ws";
import {
  selectedTaskComputed,
  torrentDetailsRefreshSignal,
  handleTorrentAction,
  showNotification,
} from "../../signals";
import type { SegmentInfo } from "./HttpSegmentsPanel";
import { EMPTY_BT_DETAILS, type TorrentDetails } from "./TorrentTabsPanel";

const ACTIVE_POLL_STATUSES = new Set([
  "DOWNLOADING",
  "STARTING",
  "RESUMING",
  "SEEDING",
  "METADATA",
  "CHECKING",
  "QUEUED",
]);

export const TORRENT_TABS = [
  { id: "general" as const, label: "General" },
  { id: "files" as const, label: "Files" },
  { id: "peers" as const, label: "Peers" },
  { id: "trackers" as const, label: "Trackers" },
] as const;

export type InspectorTabId = (typeof TORRENT_TABS)[number]["id"];

function isPollableStatus(status?: string | null): boolean {
  return Boolean(status && ACTIVE_POLL_STATUSES.has(status.toUpperCase()));
}

async function fetchTaskSegments(
  taskId: string,
  isActive: () => boolean,
  setSegments: Setter<SegmentInfo[]>
): Promise<void> {
  const res = await ws.request("download/segments", { id: taskId });
  if (isActive() && res && Array.isArray(res.segments)) {
    setSegments(res.segments);
  }
}

async function fetchTorrentDetails(
  taskId: string,
  isActive: () => boolean,
  setBtDetails: Setter<TorrentDetails>
): Promise<void> {
  if (!taskId || !ws.socket || ws.socket.readyState !== WebSocket.OPEN) return;
  try {
    const res = await ws.request("download/torrent_details", { id: taskId });
    if (isActive() && res && res.status === "ok" && res.details) {
      setBtDetails({ ...EMPTY_BT_DETAILS, ...res.details });
    }
  } catch (_) {
    // ignore transient errors
  }
}

function startPollingCycle(
  isIntervalActive: boolean,
  fetcher: (isActive: () => boolean) => Promise<void>
): () => void {
  let active = true;
  let inFlight = false;
  const run = async () => {
    if (inFlight || !ws.socket || ws.socket.readyState !== WebSocket.OPEN) return;
    inFlight = true;
    try {
      await fetcher(() => active);
    } catch (_) {
      // ignore transient polling errors
    } finally {
      inFlight = false;
    }
  };
  void run();
  const timer = isIntervalActive ? setInterval(() => void run(), 2000) : null;
  return () => {
    active = false;
    if (timer !== null) clearInterval(timer);
  };
}

function useTaskPolling(
  pollKey: Accessor<string>,
  isEnabled: () => boolean,
  isIntervalActive: () => boolean,
  onDisabled: () => void,
  fetcher: (isActive: () => boolean) => Promise<void>
): void {
  createEffect(
    on(pollKey, () => {
      if (!isEnabled()) {
        onDisabled();
        return;
      }
      onCleanup(startPollingCycle(isIntervalActive(), fetcher));
    })
  );
}

function copyInspectorText(text: string | undefined, label: string): void {
  if (!text) return;
  void navigator.clipboard.writeText(text);
  showNotification(`${label} copied to clipboard!`);
}

function formatTabLabel(tb: (typeof TORRENT_TABS)[number], details: TorrentDetails): string {
  if (tb.id === "files") return `${tb.label} (${details.files?.length ?? 0})`;
  if (tb.id === "peers") return `${tb.label} (${details.peers?.length ?? 0})`;
  if (tb.id === "trackers") return `${tb.label} (${details.trackers?.length ?? 0})`;
  return tb.label;
}

export function useInspectorData() {
  const [segments, setSegments] = createSignal<SegmentInfo[]>([]);
  const [inspectorTab, setInspectorTab] = createSignal<InspectorTabId>("general");
  const [btDetails, setBtDetails] = createSignal<TorrentDetails>(EMPTY_BT_DETAILS);
  // Narrow primitive memos prevent progress ticks from resetting tabs or re-triggering RPCs
  const selectedId = createMemo(() => selectedTaskComputed.value?.id ?? "");
  const selectedEngine = createMemo(() => selectedTaskComputed.value?.engine ?? "");
  const isPollActive = createMemo(() => isPollableStatus(selectedTaskComputed.value?.status));
  const pollKey = createMemo(() => `${selectedId()}|${selectedEngine()}|${isPollActive() ? "1" : "0"}`);

  createEffect(on(selectedId, () => { setInspectorTab("general"); setBtDetails(EMPTY_BT_DETAILS); setSegments([]); }));
  useTaskPolling(pollKey, () => Boolean(selectedId() && selectedEngine() === "HTTP"), isPollActive, () => setSegments([]), (a) => fetchTaskSegments(selectedId(), a, setSegments));
  const fetchBtDetailsNow = (taskId: string) => fetchTorrentDetails(taskId, () => selectedId() === taskId, setBtDetails);
  useTaskPolling(pollKey, () => Boolean(selectedId() && selectedEngine() === "TORRENT"), isPollActive, () => setBtDetails(EMPTY_BT_DETAILS), (a) => fetchTorrentDetails(selectedId(), a, setBtDetails));
  createEffect(on(() => torrentDetailsRefreshSignal.value, () => {
    const current = selectedTaskComputed.value;
    if (current && current.engine === "TORRENT") void fetchBtDetailsNow(current.id);
  }, { defer: true }));
  const applyTorrentAction = async (taskId: string, action: string, trackerText = "") => {
    if (await handleTorrentAction(taskId, action, trackerText)) await fetchBtDetailsNow(taskId);
  };
  return {
    segments, inspectorTab, setInspectorTab, btDetails, fetchBtDetailsNow,
    copyText: copyInspectorText, applyTorrentAction,
    getTabLabel: (tb: (typeof TORRENT_TABS)[number]) => formatTabLabel(tb, btDetails()),
  };
}
