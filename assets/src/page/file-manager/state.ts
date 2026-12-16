/**
 * Shared state signals, computed derivations, and types for the Local File Explorer.
 */

import { signal, computed } from "@/lib/signal";
import ws from "@/lib/ws";
import type { FileEntry, HostServiceConfig } from "@/types/app";
import {
  getHostProviders,
  getFileCategory,
  isAccountConfigured,
  parseSize,
  type ConfiguredHostProvider,
} from "./helpers";

export interface LocalFileEntry extends FileEntry {
  date?: string;
  item_count?: number;
  _mtimeMs?: number;
}

export interface FileMenuState {
  open: boolean;
  x: number;
  y: number;
  item: LocalFileEntry | null;
}

export interface FileModalState {
  open: boolean;
  type: "newFolder" | "rename" | "delete" | "batchDelete" | null;
  data: any;
}

export interface ToastState {
  message: string;
  type: string;
}

export interface HostUploadModalState {
  open: boolean;
  item: LocalFileEntry | null;
  hostname: string;
  accountTitle: string;
  folderID: string;
  filePath: string;
}

export interface ActiveUploadProgress {
  percent: number;
  uploaded: number;
  total: number;
  speed: number;
}

export const filemanagerGroup = ws.group("filemanager");
export const hostGroup = ws.group("host");

const MAX_BACK_STACK = 50;
const MAX_UPLOAD_LOGS = 200;

export const normalizeRelativePath = (p: string | undefined | null): string => {
  if (!p) return "";
  const clean = String(p).replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  return clean === "." ? "" : clean;
};

// --- Core FileStore State Signals ---
const filesSignal = signal<LocalFileEntry[]>([]);
const querySignal = signal<string>("");
const viewSignal = signal<"grid" | "list">("grid");
const sortKeySignal = signal<"name" | "date" | "size">("name");
const sortDirSignal = signal<"asc" | "desc">("asc");
const currentPathSignal = signal<string>("");
const foldersFirstSignal = signal<boolean>(true);
const backStackSignal = signal<string[]>([]);
const menuSignal = signal<FileMenuState>({ open: false, x: 0, y: 0, item: null });
const isLoadingSignal = signal<boolean>(false);
const listErrorSignal = signal<string | null>(null);
const selectedFileSignal = signal<LocalFileEntry | null>(null);
const selectedFilesSignal = signal<string[]>([]);
const categoryFilterSignal = signal<string>("ALL");
const modalStateSignal = signal<FileModalState>({ open: false, type: null, data: null });
const toastSignal = signal<ToastState | null>(null);
const hostConfigsSignal = signal<Record<string, HostServiceConfig>>({});
const hostUploadModalSignal = signal<HostUploadModalState>({
  open: false,
  item: null,
  hostname: "streamtape",
  accountTitle: "",
  folderID: "",
  filePath: "",
});
const uploadLogsSignal = signal<string[]>([]);
const activeUploadProgressSignal = signal<ActiveUploadProgress | null>(null);
const uploadResultSignal = signal<Record<string, any> | null>(null);
const uploadErrorSignal = signal<string | null>(null);
const isUploadingHostSignal = signal<boolean>(false);

const configuredProvidersComputed = computed<ConfiguredHostProvider[]>(() => {
  const cfg = hostConfigsSignal.value || {};
  return getHostProviders()
    .map((provider) => {
      const rawList = cfg?.[provider.id]?.upload;
      const accounts = Array.isArray(rawList) ? rawList.filter(isAccountConfigured) : [];
      return { ...provider, accounts };
    })
    .filter((provider) => provider.accounts.length > 0);
});

const categoryCountsComputed = computed<Record<string, number>>(() => {
  const counts: Record<string, number> = {
    ALL: 0,
    VIDEOS: 0,
    AUDIO: 0,
    ARCHIVES: 0,
    IMAGES: 0,
    DOCUMENTS: 0,
  };
  (filesSignal.value || []).forEach((f) => {
    counts.ALL++;
    if (f.type !== "folder") {
      const cat = getFileCategory(f.name).toUpperCase();
      if (counts[cat] !== undefined) {
        counts[cat]++;
      }
    }
  });
  return counts;
});

const visibleFilesComputed = computed<LocalFileEntry[]>(() => {
  const q = querySignal.value.toLowerCase().trim();
  const cat = categoryFilterSignal.value;
  return filesSignal.value
    .filter((f) => {
      if (q && !f.name.toLowerCase().includes(q)) return false;
      if (cat !== "ALL") {
        if (f.type === "folder") return true;
        return getFileCategory(f.name).toUpperCase() === cat;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      if (foldersFirstSignal.value && a.type !== b.type) {
        return a.type === "folder" ? -1 : 1;
      }
      let av: string | number;
      let bv: string | number;
      const key = sortKeySignal.value;
      if (key === "name") {
        av = a.name.toLowerCase();
        bv = b.name.toLowerCase();
      } else if (key === "date") {
        av = a._mtimeMs ?? 0;
        bv = b._mtimeMs ?? 0;
      } else {
        av = parseSize(a.size ?? "");
        bv = parseSize(b.size ?? "");
      }
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDirSignal.value === "asc" ? cmp : -cmp;
    });
});

const selectedItemsComputed = computed<LocalFileEntry[]>(() => {
  const selectedSet = new Set(selectedFilesSignal.value);
  return filesSignal.value.filter((f) => selectedSet.has(f.name));
});

const selectedTotalSizeComputed = computed<number>(() =>
  selectedItemsComputed.value.reduce((acc, f) => acc + (f.size || 0), 0)
);

const isAllSelectedComputed = computed<boolean>(() => {
  const visible = visibleFilesComputed.value;
  if (visible.length === 0) return false;
  const selectedSet = new Set(selectedFilesSignal.value);
  return visible.every((f) => selectedSet.has(f.name));
});

export const fileStore = {
  files: filesSignal,
  query: querySignal,
  view: viewSignal,
  sortKey: sortKeySignal,
  sortDir: sortDirSignal,
  currentPath: currentPathSignal,
  foldersFirst: foldersFirstSignal,
  backStack: backStackSignal,
  menu: menuSignal,
  isLoading: isLoadingSignal,
  listError: listErrorSignal,
  selectedFile: selectedFileSignal,
  selectedFiles: selectedFilesSignal,
  categoryFilter: categoryFilterSignal,
  modalState: modalStateSignal,
  toast: toastSignal,
  hostConfigs: hostConfigsSignal,
  hostUploadModal: hostUploadModalSignal,
  uploadLogs: uploadLogsSignal,
  activeUploadProgress: activeUploadProgressSignal,
  uploadResult: uploadResultSignal,
  uploadError: uploadErrorSignal,
  isUploadingHost: isUploadingHostSignal,
  configuredProviders: configuredProvidersComputed,
  categoryCounts: categoryCountsComputed,
  visibleFiles: visibleFilesComputed,
  selectedItems: selectedItemsComputed,
  selectedTotalSize: selectedTotalSizeComputed,
  isAllSelected: isAllSelectedComputed,
};

export const pushBackStack = (path: string): void => {
  const next = [...backStackSignal.value, path];
  backStackSignal.value =
    next.length > MAX_BACK_STACK ? next.slice(next.length - MAX_BACK_STACK) : next;
};

export const appendUploadLogs = (...entries: string[]): void => {
  if (entries.length === 0) return;
  const next = [...uploadLogsSignal.value, ...entries];
  uploadLogsSignal.value =
    next.length > MAX_UPLOAD_LOGS ? next.slice(next.length - MAX_UPLOAD_LOGS) : next;
};

let toastTimeout: ReturnType<typeof setTimeout> | null = null;

export const clearToastTimeout = (): void => {
  if (toastTimeout) {
    clearTimeout(toastTimeout);
    toastTimeout = null;
  }
};

export const showToast = (message: string, type = "info"): void => {
  if (type === "info") return;
  clearToastTimeout();
  fileStore.toast.value = { message, type };
  toastTimeout = setTimeout(() => {
    fileStore.toast.value = null;
    toastTimeout = null;
  }, 4500);
};
