import { signal } from "@/lib/signal";
import type { FileEntry, UploadTask } from "@/types/app";

export const MAX_UPLOAD_TASKS = 500;
export const MAX_LINK_HEALTH_ENTRIES = 500;

export interface UploadMetrics {
  total: number;
  uploadingCount: number;
  queuedCount: number;
  pausedCount: number;
  completedCount: number;
  failedCount: number;
}

export interface UploadContextMenuState {
  x: number;
  y: number;
  task: UploadTask;
}

export interface UploadToastState {
  message: string;
  type: "success" | "error" | "info";
}

export interface LinkHealthResult {
  task_id?: string;
  url: string;
  status: "alive" | "dead" | "unknown";
  http_status?: number;
  reason?: string;
  checked_at?: string;
}

// --- State Signals ---
export const autoTasksSignal = signal<UploadTask[]>([]);
export const hostUploadsSignal = signal<UploadTask[]>([]);
export const linkHealthMapSignal = signal<Record<string, LinkHealthResult>>({});
export const checkingLinksSignal = signal<boolean>(false);
export const localFilesSignal = signal<FileEntry[]>([]);
export const selectedTaskIdSignal = signal<string | null>(null);
export const serverMetricsSignal = signal<UploadMetrics | null>(null);

// Filters and Sort
export const statusFilterSignal = signal<string>("UPLOADING"); // ALL, UPLOADING, PAUSED, COMPLETED, FAILED
export const sortBySignal = signal<string>("newest"); // newest, oldest, name, size, progress, speed
export const searchQuerySignal = signal<string>("");

// Modal & Context Menu
export const contextMenuSignal = signal<UploadContextMenuState | null>(null);
export const showAddModalSignal = signal<boolean>(false);
export const showLimitsModalSignal = signal<boolean>(false);
export const uploadModeSignal = signal<"local" | "url">("local");
export const directUrlSignal = signal<string>("");
export const directFileNameSignal = signal<string>("");
export const targetAccountTitleSignal = signal<string>("");
export const targetFolderIdSignal = signal<string>("");
export const selectedHostFileSignal = signal<string>("");
export const targetHostProviderSignal = signal<string>("streamtape");

// Status / Feedback
export const loadingSignal = signal<boolean>(false);
export const errorSignal = signal<string | null>(null);
export const toastSignal = signal<UploadToastState | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const clearToastTimer = (): void => {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
};

/**
 * Triggers a toast notification banner.
 */
export const showToast = (
  message: string,
  type: "success" | "error" | "info" = "success"
): void => {
  clearToastTimer();
  toastSignal.value = { message, type };
  toastTimer = setTimeout(() => {
    toastTimer = null;
    toastSignal.value = null;
  }, 3500);
};
