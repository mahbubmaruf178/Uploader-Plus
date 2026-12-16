import { batch, onCleanup, onMount } from "solid-js";
import ws from "@/lib/ws";
import type { DownloadTask } from "@/types/app";
import {
  categoryCountsSignal,
  contextMenuSignal,
  fetchTasks,
  globalStatsSignal,
  statusCountsSignal,
  statusFilterSignal,
  tasksSignal,
} from "./signals";

function countsChanged(
  prev: Record<string, number> | null | undefined,
  next: Record<string, number> | null | undefined
): boolean {
  if (!next) return false;
  if (!prev) return true;
  for (const key of ["ALL", "DOWNLOADING", "QUEUED", "PAUSED", "COMPLETED", "FAILED"]) {
    if ((prev[key] || 0) !== (next[key] || 0)) return true;
  }
  return false;
}

function mergeActiveTasks(currentTasks: DownloadTask[], activeMap: Map<string, DownloadTask>) {
  const currentIds = new Set(currentTasks.map((t) => t.id));
  let changed = false;
  let activeTransitioned = false;
  const updated = currentTasks.map((t) => {
    if (activeMap.has(t.id)) {
      changed = true;
      return { ...t, ...activeMap.get(t.id) };
    }
    if (t.status === "DOWNLOADING" || t.status === "STARTING" || t.status === "RESUMING" || t.status === "QUEUED") {
      activeTransitioned = true;
    }
    return t;
  });
  for (const id of activeMap.keys()) {
    if (!currentIds.has(id)) {
      activeTransitioned = true;
      break;
    }
  }
  return { changed, activeTransitioned, updated };
}

function applyStreamBatch(data: any): boolean {
  let activeTransitioned = false;
  batch(() => {
    if (data.status_counts) statusCountsSignal.value = data.status_counts;
    if (data.category_counts) categoryCountsSignal.value = data.category_counts;
    if (data.global) globalStatsSignal.value = data.global;
    const filter = statusFilterSignal.value;
    if (filter === "DOWNLOADING" || filter === "QUEUED") {
      if (data.tasks) tasksSignal.value = data.tasks;
    } else if (filter === "ALL" && Array.isArray(data.tasks)) {
      const activeMap = new Map<string, DownloadTask>(data.tasks.map((t: DownloadTask) => [t.id, t]));
      const merged = mergeActiveTasks(tasksSignal.value || [], activeMap);
      activeTransitioned = merged.activeTransitioned;
      if (merged.changed) tasksSignal.value = merged.updated;
    }
  });
  return activeTransitioned;
}

function mergeTaskProgressItem(t: DownloadTask, p: any): DownloadTask {
  return {
    ...t,
    progress: p.progress ?? t.progress,
    downloaded: p.downloaded ?? t.downloaded,
    size: p.size || t.size,
    speedDl: p.speedDl ?? t.speedDl,
    speedUl: p.speedUl ?? t.speedUl,
    eta: p.eta ?? t.eta,
    peersConnected: p.peersConnected ?? t.peersConnected,
    peersTotal: p.peersTotal ?? t.peersTotal,
    seeders: p.seeders ?? t.seeders,
  };
}

function handleTaskProgress(data: any): void {
  if (!data || !Array.isArray(data.tasks) || data.tasks.length === 0) return;
  const progressMap = new Map<string, any>(data.tasks.map((p: any) => [p.id, p]));
  let changed = false;
  const updated = (tasksSignal.value || []).map((t) => {
    if (!progressMap.has(t.id)) return t;
    changed = true;
    return mergeTaskProgressItem(t, progressMap.get(t.id));
  });
  if (changed) tasksSignal.value = updated;
}

function subscribeDownloadStream(
  handleStreamUpdate: (data: any) => void,
  handleWsOpen: () => void,
  handleWindowClick: () => void
): void {
  window.addEventListener("click", handleWindowClick);
  ws.on("download/start_stream", handleStreamUpdate);
  ws.on("download/stats", handleStreamUpdate);
  ws.on("download/task-progress", handleTaskProgress);
  ws.on("ws/open", handleWsOpen);
  handleWsOpen();
}

function createSilentRefreshScheduler() {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = () => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void fetchTasks(true); }, 250);
  };
  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return { schedule, clear };
}

function unsubscribeDownloadStream(
  handleStreamUpdate: (data: any) => void,
  handleWsOpen: () => void,
  handleWindowClick: () => void
): void {
  window.removeEventListener("click", handleWindowClick);
  ws.off("download/start_stream", handleStreamUpdate);
  ws.off("download/stats", handleStreamUpdate);
  ws.off("download/task-progress", handleTaskProgress);
  ws.off("ws/open", handleWsOpen);
  ws.unsubscribe("downloads");
  ws.send("download/stop_stream", {});
}

export function useDownloadStream(): void {
  onMount(() => {
    const refresh = createSilentRefreshScheduler();
    const handleStreamUpdate = (data: any) => {
      if (!data) return;
      const didCountsChange = countsChanged(statusCountsSignal.value, data.status_counts);
      const activeTransitioned = applyStreamBatch(data);
      const filter = statusFilterSignal.value;
      if (filter !== "DOWNLOADING" && filter !== "QUEUED" && (didCountsChange || activeTransitioned)) {
        refresh.schedule();
      }
    };
    const handleWindowClick = () => { if (contextMenuSignal.value) contextMenuSignal.value = null; };
    const handleWsOpen = () => { void fetchTasks(); ws.subscribe("downloads"); ws.send("download/start_stream", {}); };
    subscribeDownloadStream(handleStreamUpdate, handleWsOpen, handleWindowClick);
    onCleanup(() => {
      refresh.clear();
      unsubscribeDownloadStream(handleStreamUpdate, handleWsOpen, handleWindowClick);
    });
  });
}
