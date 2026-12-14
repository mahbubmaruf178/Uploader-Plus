import { signal, computed, batch } from "@/lib/signal";
import ws from "@/lib/ws";
import type { DownloadTask } from "@/types/app";
import { classifyClientSide, compareLIFO } from "./helpers";

export interface DownloadGlobalStats {
  downloadSpeed: number;
  uploadSpeed: number;
  diskFree: number;
  [key: string]: any;
}

export interface DownloadContextMenuState {
  x: number;
  y: number;
  task: DownloadTask;
}

export interface DownloadToastState {
  message: string;
  type: "success" | "error" | "info";
}

// --- Core State Signals ---
export const tasksSignal = signal<DownloadTask[]>([]);
export const initialLoadedSignal = signal<boolean>(false);
export const globalStatsSignal = signal<DownloadGlobalStats>({
  downloadSpeed: 0,
  uploadSpeed: 0,
  diskFree: 0,
});
export const selectedTaskIdSignal = signal<string | null>(null);

// --- Filter & Sorting Signals ---
export const statusFilterSignal = signal<string>("DOWNLOADING");
export const categoryFilterSignal = signal<string>("ALL");
export const engineFilterSignal = signal<string>("ALL"); // ALL, HTTP, TORRENT
export const sortBySignal = signal<string>("newest"); // newest, oldest, name, size, progress, speed
export const searchQuerySignal = signal<string>("");

// --- Modal & Context Menu Signals ---
export const showAddModalSignal = signal<boolean>(false);
export const showLimitsModalSignal = signal<boolean>(false);
export const deleteTargetSignal = signal<DownloadTask | null>(null);
export const deleteDiskFilesSignal = signal<boolean>(false);
export const refreshUrlTaskSignal = signal<DownloadTask | null>(null);
export const contextMenuSignal = signal<DownloadContextMenuState | null>(null);
export const toastSignal = signal<DownloadToastState | null>(null);
export const torrentDetailsRefreshSignal = signal<number>(0);

/**
 * Triggers a toast notification alert.
 */
export function showNotification(message: string, type: "success" | "error" | "info" = "success"): void {
  toastSignal.value = { message, type };
  setTimeout(() => {
    if (toastSignal.value?.message === message) {
      toastSignal.value = null;
    }
  }, 3500);
}

// Counts Signals from Server
export const statusCountsSignal = signal<Record<string, number>>({
  ALL: 0,
  DOWNLOADING: 0,
  QUEUED: 0,
  PAUSED: 0,
  COMPLETED: 0,
  FAILED: 0,
});

export const categoryCountsSignal = signal<Record<string, number>>({
  ALL: 0,
  Video: 0,
  Compressed: 0,
  Music: 0,
  Programs: 0,
  Documents: 0,
  General: 0,
});

// Computed: Categories counts for category filter pills (respects active status, engine & search filters)
export const categoryCountsComputed = computed<Record<string, number>>(() => {
  const tasks = tasksSignal.value || [];
  const statusFilter = statusFilterSignal.value;
  const engineFilter = engineFilterSignal.value;
  const searchQuery = searchQuerySignal.value.trim().toLowerCase();

  if (
    tasks.length === 0 &&
    statusFilter === "ALL" &&
    engineFilter === "ALL" &&
    searchQuery === ""
  ) {
    const fromServer = categoryCountsSignal.value;
    if (fromServer && typeof fromServer.ALL === "number" && fromServer.ALL > 0) {
      return fromServer;
    }
  }

  const counts: Record<string, number> = {
    ALL: 0,
    Video: 0,
    Compressed: 0,
    Music: 0,
    Programs: 0,
    Documents: 0,
    General: 0,
  };

  for (const t of tasks) {
    if (statusFilter === "DOWNLOADING") {
      if (t.status !== "DOWNLOADING" && t.status !== "STARTING" && t.status !== "RESUMING") {
        continue;
      }
    } else if (statusFilter === "PAUSED") {
      if (t.status !== "PAUSED" && t.status !== "PAUSING" && t.status !== "CANCELLED") {
        continue;
      }
    } else if (statusFilter === "FAILED") {
      if (t.status !== "FAILED") {
        continue;
      }
    } else if (statusFilter !== "ALL" && t.status !== statusFilter) {
      continue;
    }
    if (engineFilter !== "ALL" && t.engine !== engineFilter) continue;
    if (searchQuery !== "") {
      const match =
        (t.name || "").toLowerCase().includes(searchQuery) ||
        (t.url || "").toLowerCase().includes(searchQuery) ||
        String(t.infoHash || "").toLowerCase().includes(searchQuery);
      if (!match) continue;
    }
    counts.ALL++;
    const cat = classifyClientSide(t);
    counts[cat] = (counts[cat] || 0) + 1;
  }
  return counts;
});

// Computed: Selected Task object
export const selectedTaskComputed = computed<DownloadTask | null>(() => {
  const id = selectedTaskIdSignal.value;
  if (!id) return null;
  return (tasksSignal.value || []).find((t) => t.id === id) || null;
});

// Computed: Counts per status for status filter buttons
export const statusCountsComputed = computed<Record<string, number>>(() => {
  const fromServer = statusCountsSignal.value;
  if (fromServer && typeof fromServer.ALL === "number" && fromServer.ALL > 0) {
    return fromServer;
  }
  const tasks = tasksSignal.value || [];
  const counts: Record<string, number> = {
    ALL: tasks.length,
    DOWNLOADING: 0,
    QUEUED: 0,
    PAUSED: 0,
    COMPLETED: 0,
    FAILED: 0,
  };
  for (const t of tasks) {
    if (t.status === "DOWNLOADING" || t.status === "STARTING" || t.status === "RESUMING") {
      counts.DOWNLOADING++;
    } else if (t.status === "QUEUED") {
      counts.QUEUED++;
    } else if (t.status === "PAUSED" || t.status === "PAUSING" || t.status === "CANCELLED") {
      counts.PAUSED++;
    } else if (t.status === "COMPLETED") {
      counts.COMPLETED++;
    } else if (t.status === "FAILED") {
      counts.FAILED++;
    }
  }
  return counts;
});

// Computed: Filtered and Sorted Task list (LIFO by default: Last In First Out)
export const filteredTasksComputed = computed<DownloadTask[]>(() => {
  const tasks = tasksSignal.value || [];
  const statusFilter = statusFilterSignal.value;
  const engineFilter = engineFilterSignal.value;
  const categoryFilter = categoryFilterSignal.value;
  const searchQuery = searchQuerySignal.value.trim().toLowerCase();
  const sortBy = sortBySignal.value;

  const list = tasks.filter((t) => {
    if (statusFilter === "DOWNLOADING") {
      if (t.status !== "DOWNLOADING" && t.status !== "STARTING" && t.status !== "RESUMING") {
        return false;
      }
    } else if (statusFilter === "PAUSED") {
      if (t.status !== "PAUSED" && t.status !== "PAUSING" && t.status !== "CANCELLED") {
        return false;
      }
    } else if (statusFilter === "FAILED") {
      if (t.status !== "FAILED") {
        return false;
      }
    } else if (statusFilter !== "ALL" && t.status !== statusFilter) {
      return false;
    }
    if (engineFilter !== "ALL" && t.engine !== engineFilter) return false;
    if (categoryFilter !== "ALL" && classifyClientSide(t) !== categoryFilter) return false;
    if (searchQuery !== "") {
      return (
        (t.name || "").toLowerCase().includes(searchQuery) ||
        (t.url || "").toLowerCase().includes(searchQuery) ||
        String(t.infoHash || "").toLowerCase().includes(searchQuery)
      );
    }
    return true;
  });

  return [...list].sort((a, b) => {
    if (sortBy === "oldest") return -compareLIFO(a, b);
    if (sortBy === "name") return (a.name || "").localeCompare(b.name || "");
    if (sortBy === "size") return (b.size || b.total || 0) - (a.size || a.total || 0);
    if (sortBy === "progress") return (b.progress || 0) - (a.progress || 0);
    if (sortBy === "speed") return (b.speedDl || 0) - (a.speedDl || 0);
    return compareLIFO(a, b);
  });
});

// Actions
export async function fetchTasks(statusOrSilent?: string | boolean): Promise<void> {
  const status =
    typeof statusOrSilent === "string" && statusOrSilent
      ? statusOrSilent
      : statusFilterSignal.value;
  try {
    const response = await ws.request("download/list", { status });
    if (response && response.status === "ok") {
      batch(() => {
        if (response.tasks) tasksSignal.value = response.tasks;
        if (response.global) globalStatsSignal.value = response.global;
        if (response.status_counts) statusCountsSignal.value = response.status_counts;
        if (response.category_counts) categoryCountsSignal.value = response.category_counts;
        initialLoadedSignal.value = true;
      });
    }
  } catch (err) {
    console.error("Failed to fetch download list:", err);
    initialLoadedSignal.value = true;
  }
}

export async function handlePause(id: string): Promise<void> {
  try {
    const res = await ws.request("download/pause", { id });
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed to pause download", "error");
      return;
    }
    showNotification("Download paused");
    await fetchTasks();
  } catch (err: any) {
    showNotification(err?.message || "Failed to pause", "error");
  }
}

export async function handleResume(id: string): Promise<void> {
  try {
    const res = await ws.request("download/resume", { id });
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed to resume download", "error");
      return;
    }
    showNotification("Download resumed");
    await fetchTasks();
  } catch (err: any) {
    showNotification(err?.message || "Failed to resume", "error");
  }
}

export async function handlePauseAll(): Promise<void> {
  try {
    const res = await ws.request("download/pause_all", {});
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed to pause all downloads", "error");
      return;
    }
    showNotification(res?.message || "Paused all active downloads");
    await fetchTasks();
  } catch (err: any) {
    showNotification(err?.message || "Failed to pause all", "error");
  }
}

export async function handleResumeAll(): Promise<void> {
  try {
    const res = await ws.request("download/resume_all", {});
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed to resume all downloads", "error");
      return;
    }
    showNotification(res?.message || "Resumed all downloads");
    await fetchTasks();
  } catch (err: any) {
    showNotification(err?.message || "Failed to resume all", "error");
  }
}

export async function handleClearCompleted(): Promise<void> {
  try {
    const res = await ws.request("download/clear_completed", { deleteFiles: false });
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed to clear completed downloads", "error");
      return;
    }
    showNotification(res?.message || "Cleared completed downloads");
    await fetchTasks();
  } catch (err: any) {
    showNotification(err?.message || "Failed to clear completed", "error");
  }
}

export function openDeleteModal(task: DownloadTask): void {
  batch(() => {
    deleteTargetSignal.value = task;
    deleteDiskFilesSignal.value = false;
  });
}

export async function confirmDeleteTask(): Promise<void> {
  const target = deleteTargetSignal.value;
  if (!target) return;
  const deleteFiles = deleteDiskFilesSignal.value;
  try {
    const res = await ws.request("download/delete", {
      id: target.id,
      deleteFiles,
    });
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed to delete task", "error");
      return;
    }
    batch(() => {
      if (selectedTaskIdSignal.value === target.id) {
        selectedTaskIdSignal.value = null;
      }
      deleteTargetSignal.value = null;
    });
    showNotification(deleteFiles ? "Task and disk files deleted" : "Task removed from list");
    await fetchTasks();
  } catch (err: any) {
    showNotification(err?.message || "Failed to delete task", "error");
  }
}

export function openRefreshUrlModal(task: DownloadTask): void {
  refreshUrlTaskSignal.value = task;
}

export async function handleTorrentAction(
  id: string,
  action: string,
  trackerText = ""
): Promise<boolean> {
  try {
    const res = await ws.request("download/torrent_action", {
      id,
      action,
      trackerText,
    });
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || `Failed executing ${action}`, "error");
      return false;
    }
    torrentDetailsRefreshSignal.value = torrentDetailsRefreshSignal.value + 1;
    showNotification(res?.message || `Action ${action} executed`);
    await fetchTasks(true);
    return true;
  } catch (err: any) {
    showNotification(err?.message || `Failed executing ${action}`, "error");
    return false;
  }
}

export async function handleSetFilePriority(
  id: string,
  fileIndex: number,
  priority: string
): Promise<boolean> {
  try {
    const res = await ws.request("download/torrent_file_priority", {
      id,
      fileIndex,
      priority,
    });
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed updating file priority", "error");
      return false;
    }
    torrentDetailsRefreshSignal.value = torrentDetailsRefreshSignal.value + 1;
    showNotification(res?.message || "Updated file priority");
    return true;
  } catch (err: any) {
    showNotification(err?.message || "Failed updating file priority", "error");
    return false;
  }
}
