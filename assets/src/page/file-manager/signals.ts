/**
 * State signals and WebSocket actions for the Local File Explorer.
 *
 * Responsibilities:
 * - Local filesystem navigation (directory traversal, breadcrumbs, back-stack).
 * - Multi-selection and batch operations (batch delete, batch download).
 * - File operations (create folder, rename, delete file/folder).
 * - Multi-host direct upload modal integration (upload local file to cloud host).
 * - Search query and file category filtering.
 */

import { signal, computed, batch } from "@/lib/signal";
import ws from "@/lib/ws";
import type { FileEntry, HostServiceConfig } from "@/types/app";
import {
  getHostProviders,
  getFileCategory,
  getHostMeta,
  isAccountConfigured,
  joinPath,
  parseSize,
  formatBytes,
  getDownloadUrl,
  type ConfiguredHostProvider,
} from "./helpers";

export interface LocalFileEntry extends FileEntry {
  date?: string;
  item_count?: number;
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

const filemanagerGroup = ws.group("filemanager");
const hostGroup = ws.group("host");

const MAX_BACK_STACK = 50;
const MAX_UPLOAD_LOGS = 200;

const pushBackStack = (path: string) => {
  const next = [...backStackSignal.value, path];
  backStackSignal.value =
    next.length > MAX_BACK_STACK ? next.slice(next.length - MAX_BACK_STACK) : next;
};

const appendUploadLogs = (...entries: string[]) => {
  if (entries.length === 0) return;
  const next = [...uploadLogsSignal.value, ...entries];
  uploadLogsSignal.value =
    next.length > MAX_UPLOAD_LOGS ? next.slice(next.length - MAX_UPLOAD_LOGS) : next;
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
  return getHostProviders().map((provider) => {
    const rawList = cfg?.[provider.id]?.upload;
    const accounts = Array.isArray(rawList) ? rawList.filter(isAccountConfigured) : [];
    return {
      ...provider,
      accounts,
    };
  }).filter((provider) => provider.accounts.length > 0);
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
        av = new Date(a.date || 0).getTime();
        bv = new Date(b.date || 0).getTime();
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

const selectedTotalSizeComputed = computed<number>(() => {
  return selectedItemsComputed.value.reduce((acc, f) => acc + (f.size || 0), 0);
});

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

let toastTimeout: ReturnType<typeof setTimeout> | null = null;
let activeUploadIds = new Set<string>();
let fetchSeq = 0;

const normalizeRelativePath = (p: string | undefined | null): string => {
  if (!p) return "";
  const clean = String(p).replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  return clean === "." ? "" : clean;
};

// --- Action Methods ---

export const actions = {
  fetchList: async (path: string = fileStore.currentPath.value): Promise<void> => {
    const seq = ++fetchSeq;
    const reqPath = normalizeRelativePath(path);
    fileStore.isLoading.value = true;
    fileStore.listError.value = null;
    try {
      const res = await filemanagerGroup.get("list", { path: reqPath });
      if (seq !== fetchSeq) return;
      if (!res || (res.status && res.status !== "ok")) {
        const msg = res?.message || "Failed to load directory";
        fileStore.listError.value = msg;
        actions.showToast(`Failed to open folder: ${msg}`, "error");
        return;
      }
      const items: LocalFileEntry[] = Array.isArray(res.files) ? res.files : [];
      const nextPath =
        res.path !== undefined ? normalizeRelativePath(res.path) : reqPath;

      batch(() => {
        fileStore.files.value = items;
        fileStore.listError.value = null;
        fileStore.selectedFile.value = null;
        fileStore.selectedFiles.value = [];
        if (fileStore.currentPath.value !== nextPath) {
          fileStore.currentPath.value = nextPath;
        }
      });
    } catch (e: any) {
      if (seq !== fetchSeq) return;
      console.error("Failed to load files:", e);
      const msg = e?.message || "Failed to load directory";
      fileStore.listError.value = msg;
      actions.showToast(`Failed to load files: ${msg}`, "error");
    } finally {
      if (seq === fetchSeq) {
        fileStore.isLoading.value = false;
      }
    }
  },

  apiAction: async (action: string, params: Record<string, any>): Promise<void> => {
    fileStore.isLoading.value = true;
    try {
      const res = await filemanagerGroup.get(action, {
        path: fileStore.currentPath.value,
        ...params,
      });
      if (res && res.status && res.status !== "ok") {
        throw new Error(res.message || `Operation "${action}" failed`);
      }
      await actions.fetchList(fileStore.currentPath.value);
    } finally {
      fileStore.isLoading.value = false;
    }
  },

  rename: (oldName: string, newName: string) =>
    actions.apiAction("rename", { oldName, newName }),

  delete: (name: string) => actions.apiAction("delete", { name }),

  mkdir: (name: string) => actions.apiAction("mkdir", { name }),

  // Multi-Selection Controls
  toggleSelect: (name: string) => {
    const set = new Set(fileStore.selectedFiles.value);
    if (set.has(name)) {
      set.delete(name);
    } else {
      set.add(name);
    }
    fileStore.selectedFiles.value = Array.from(set);
  },

  selectAll: () => {
    const visibleNames = fileStore.visibleFiles.value.map((f) => f.name);
    fileStore.selectedFiles.value = visibleNames;
  },

  clearSelection: () => {
    fileStore.selectedFiles.value = [];
  },

  toggleSelectAll: () => {
    if (fileStore.isAllSelected.value) {
      actions.clearSelection();
    } else {
      actions.selectAll();
    }
  },

  // Modal Controls
  openModal: (type: FileModalState["type"], data: any = null) => {
    fileStore.modalState.value = { open: true, type, data };
  },

  closeModal: () => {
    fileStore.modalState.value = { open: false, type: null, data: null };
  },

  // Column Header Sorting
  toggleSort: (key: "name" | "date" | "size") => {
    if (fileStore.sortKey.value === key) {
      fileStore.sortDir.value = fileStore.sortDir.value === "asc" ? "desc" : "asc";
    } else {
      batch(() => {
        fileStore.sortKey.value = key;
        fileStore.sortDir.value = "asc";
      });
    }
  },

  // Direct Browser Download
  downloadItem: (item: LocalFileEntry) => {
    const fullPath = joinPath(fileStore.currentPath.value, item.name);
    const link = document.createElement("a");
    link.href = getDownloadUrl(fullPath);
    link.download = item.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  // Batch Operations
  batchDelete: async (): Promise<void> => {
    const names = fileStore.selectedFiles.value;
    if (names.length === 0) return;
    fileStore.isLoading.value = true;
    try {
      const res = await filemanagerGroup.get("batch-delete", {
        path: fileStore.currentPath.value,
        names,
      });
      if (res && res.status && res.status !== "ok" && res.status !== "partial") {
        throw new Error(res.message || "Batch delete failed");
      }
      batch(() => {
        fileStore.selectedFiles.value = [];
        fileStore.selectedFile.value = null;
      });
      await actions.fetchList(fileStore.currentPath.value);
      const failedCount = Number(res?.failed || 0);
      const deletedCount = Number(res?.deleted ?? names.length - failedCount);
      if (res?.status === "partial" || failedCount > 0) {
        const firstErr = Array.isArray(res?.errors) && res.errors.length > 0 ? ` (${res.errors[0]})` : "";
        actions.showToast(
          `Deleted ${deletedCount} item(s), ${failedCount} failed${firstErr}`,
          "warning"
        );
      } else {
        actions.showToast(`Deleted ${deletedCount} item(s)`, "success");
      }
    } catch (err: any) {
      console.error("Batch delete failed:", err);
      actions.showToast(`Batch delete failed: ${err?.message || err}`, "error");
    } finally {
      fileStore.isLoading.value = false;
      actions.closeModal();
    }
  },

  // Batch Upload to Host
  batchUploadToHost: (hostname: string, accountTitle = "", folderID = "") => {
    const selected = fileStore.selectedItems.value.filter((f) => f.type !== "folder");
    if (selected.length === 0) {
      actions.showToast("No files selected to upload", "warning");
      return;
    }
    const meta = getHostMeta(hostname);
    selected.forEach((item) => {
      const fullPath = joinPath(fileStore.currentPath.value, item.name);
      ws.send("host/upload", {
        hostname,
        title: accountTitle,
        folder_id: folderID,
        file_path: fullPath,
      });
    });
    actions.showToast(`Queued ${selected.length} file(s) for upload to ${meta.label}`, "success");
    actions.clearSelection();
  },

  showToast: (message: string, type = "info") => {
    if (type === "info") return;
    if (toastTimeout) clearTimeout(toastTimeout);
    fileStore.toast.value = { message, type };
    toastTimeout = setTimeout(() => {
      fileStore.toast.value = null;
      toastTimeout = null;
    }, 4500);
  },

  navigateToPath: (targetPath: string) => {
    const next = normalizeRelativePath(targetPath);
    const curr = normalizeRelativePath(fileStore.currentPath.value);
    if (next === curr) return;
    batch(() => {
      pushBackStack(curr);
      fileStore.query.value = "";
      fileStore.currentPath.value = next;
    });
  },

  openFolder: (name: string) => {
    const next = normalizeRelativePath(joinPath(fileStore.currentPath.value, name));
    batch(() => {
      pushBackStack(normalizeRelativePath(fileStore.currentPath.value));
      fileStore.query.value = "";
      fileStore.currentPath.value = next;
    });
  },

  goUp: () => {
    const curr = normalizeRelativePath(fileStore.currentPath.value);
    if (!curr) return;
    const parts = curr.split("/").filter(Boolean);
    parts.pop();
    const up = parts.join("/");

    batch(() => {
      pushBackStack(curr);
      fileStore.query.value = "";
      fileStore.currentPath.value = up;
    });
  },

  goBack: () => {
    const stack = fileStore.backStack.value;
    if (stack.length === 0) return;
    const prev = normalizeRelativePath(stack[stack.length - 1]);

    batch(() => {
      fileStore.query.value = "";
      fileStore.currentPath.value = prev;
      fileStore.backStack.value = stack.slice(0, -1);
    });
  },

  goHome: () => {
    const curr = normalizeRelativePath(fileStore.currentPath.value);
    if (!curr) return;
    batch(() => {
      pushBackStack(curr);
      fileStore.query.value = "";
      fileStore.currentPath.value = "";
    });
  },

  openMenu: (e: MouseEvent, item: LocalFileEntry) => {
    e.preventDefault();
    e.stopPropagation();
    if (!fileStore.hostConfigs.value || Object.keys(fileStore.hostConfigs.value).length === 0) {
      void actions.fetchHostConfigs();
    }
    fileStore.menu.value = { open: true, x: e.clientX, y: e.clientY, item };
  },

  closeMenu: () => {
    fileStore.menu.value = { ...fileStore.menu.value, open: false };
  },

  fetchHostConfigs: async (): Promise<void> => {
    try {
      const res = await hostGroup.get("read", {});
      const hosts = res?.host || res?.hosts;
      if (res?.status === "ok" && hosts) {
        fileStore.hostConfigs.value = hosts;
      }
    } catch (e) {
      console.error("Failed to fetch host configs:", e);
    }
  },

  openHostUpload: (item: LocalFileEntry, hostname = "", preferredAccountTitle = "") => {
    const configured = fileStore.configuredProviders.value;
    const effectiveHost = hostname || (configured.length > 0 ? configured[0].id : "streamtape");
    const fullPath = joinPath(fileStore.currentPath.value, item.name);
    const now = new Date().toLocaleTimeString();
    const meta = getHostMeta(effectiveHost);
    const accounts = (fileStore.hostConfigs.value?.[effectiveHost]?.upload || []).filter(
      isAccountConfigured
    );
    const defaultAccount = preferredAccountTitle || accounts[0]?.title || "";

    batch(() => {
      fileStore.hostUploadModal.value = {
        open: true,
        item,
        hostname: effectiveHost,
        accountTitle: defaultAccount,
        folderID: "",
        filePath: fullPath,
      };
      fileStore.uploadLogs.value = [
        `[${now}] [INIT] Selected file: ${item.name} (${formatBytes(item.size)})`,
        `[${now}] [INIT] Target Host: ${meta.label.toUpperCase()}${defaultAccount ? ` (${defaultAccount})` : ""}`,
        `[${now}] [READY] Click "Start Upload" to begin streaming to ${meta.label}.`,
      ];
      fileStore.activeUploadProgress.value = null;
      fileStore.uploadResult.value = null;
      fileStore.uploadError.value = null;
      fileStore.isUploadingHost.value = false;
    });
  },

  startHostUpload: () => {
    const modal = fileStore.hostUploadModal.value;
    if (!modal.open || !modal.filePath) return;
    const now = new Date().toLocaleTimeString();
    const meta = getHostMeta(modal.hostname);

    if (modal.hostname === "all") {
      const cfg = fileStore.hostConfigs.value || {};
      const targets: Array<{ hostname: string; label: string; title: string }> = [];
      getHostProviders().forEach((p) => {
        const list = (cfg?.[p.id]?.upload || []).filter(isAccountConfigured);
        list.forEach((acc) => {
          targets.push({ hostname: p.id, label: p.label, title: acc.title || "" });
        });
      });

      if (targets.length === 0) {
        fileStore.uploadError.value =
          "No configured host accounts found. Configure a host account first.";
        actions.showToast("No configured host accounts found", "error");
        return;
      }

      batch(() => {
        fileStore.isUploadingHost.value = true;
        fileStore.uploadError.value = null;
        fileStore.uploadResult.value = null;
        appendUploadLogs(
          `[${now}] [START] Dispatching ${targets.length} upload task(s) across configured hosts: ${targets
            .map((t) => `${t.label}${t.title ? ` (${t.title})` : ""}`)
            .join(", ")}`
        );
      });

      activeUploadIds = new Set<string>();
      targets.forEach((t, idx) => {
        const uid = `fm_up_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
        activeUploadIds.add(uid);
        ws.send("host/upload", {
          upload_id: uid,
          hostname: t.hostname,
          title: t.title,
          folder_id: modal.folderID || "",
          file_path: modal.filePath,
        });
      });
      return;
    }

    batch(() => {
      fileStore.isUploadingHost.value = true;
      fileStore.uploadError.value = null;
      fileStore.uploadResult.value = null;
      appendUploadLogs(
        `[${now}] [START] Connecting to ${meta.label.toUpperCase()}${
          modal.accountTitle ? ` [${modal.accountTitle}]` : ""
        }${modal.folderID ? ` (folder: ${modal.folderID})` : ""} upload server...`,
        `[${now}] [STREAM] Preparing streaming payload...`
      );
    });

    const uploadPath =
      modal.filePath ||
      modal.item?.path ||
      joinPath(fileStore.currentPath.value, modal.item?.name || "");
    const uid = `fm_up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    activeUploadIds = new Set<string>([uid]);
    ws.send("host/upload", {
      upload_id: uid,
      hostname: modal.hostname,
      title: modal.accountTitle || "",
      folder_id: modal.folderID || "",
      file_path: uploadPath,
    });
  },

  appendUploadLogs,

  closeHostUpload: () => {
    activeUploadIds = new Set<string>();
    fileStore.hostUploadModal.value = {
      ...fileStore.hostUploadModal.value,
      open: false,
    };
  },
};

export const initWebSocketListeners = (): (() => void) => {
  void actions.fetchList();
  void actions.fetchHostConfigs();

  let lastProgressLogTime = 0;

  const matchesModalUpload = (data: any): boolean => {
    if (!fileStore.hostUploadModal.value.open) return false;
    if (activeUploadIds.size === 0) return false;
    if (data?.upload_id) {
      return activeUploadIds.has(String(data.upload_id));
    }
    return false;
  };

  const handleProgress = (data: any) => {
    if (!matchesModalUpload(data)) return;
    const nowTs = Date.now();
    const nowStr = new Date().toLocaleTimeString();

    batch(() => {
      fileStore.activeUploadProgress.value = {
        percent: Number(data.percent || 0),
        uploaded: Number(data.uploaded || 0),
        total: Number(data.total || 0),
        speed: Number(data.speed || 0),
      };

      if (nowTs - lastProgressLogTime > 2000 || Number(data.percent || 0) >= 100) {
        lastProgressLogTime = nowTs;
        const speedStr = data.speed ? `${formatBytes(data.speed)}/s` : "calculating...";
        const logLine = `[${nowStr}] [PROGRESS] ${Number(data.percent || 0).toFixed(1)}% | ${formatBytes(
          data.uploaded
        )} / ${formatBytes(data.total)} | ${speedStr}`;
        appendUploadLogs(logLine);
      }
    });
  };

  const handleComplete = (data: any) => {
    if (!matchesModalUpload(data)) return;
    const nowStr = new Date().toLocaleTimeString();
    if (data?.upload_id) {
      activeUploadIds.delete(String(data.upload_id));
    }
    const allDone = activeUploadIds.size === 0;

    const res = data.result || {};
    const host = String(data.hostname || fileStore.hostUploadModal.value.hostname || "").toLowerCase();
    let url = "";
    if (typeof res === "string") {
      url = res;
    } else if (res.result && res.result.url) {
      url = res.result.url;
    } else if (res.url) {
      url = res.url;
    } else if (res.watch_url) {
      url = res.watch_url;
    } else if (res.link) {
      url = res.link;
    } else if (host === "streamtape" && res.result && res.result.file_id) {
      url = `https://streamtape.com/v/${res.result.file_id}`;
    }

    batch(() => {
      if (allDone) {
        fileStore.isUploadingHost.value = false;
      }
      fileStore.uploadResult.value =
        typeof res === "object" && res !== null
          ? { ...res, formattedUrl: url }
          : { value: res, formattedUrl: url };
      appendUploadLogs(
        `[${nowStr}] [SUCCESS]${host ? ` [${host.toUpperCase()}]` : ""} File streaming completed successfully!`,
        url
          ? `[${nowStr}] [LINK] Watch URL: ${url}`
          : `[${nowStr}] [RESPONSE] ${JSON.stringify(res)}`
      );
    });
  };

  const handleError = (data: any) => {
    if (!matchesModalUpload(data)) return;
    const nowStr = new Date().toLocaleTimeString();
    if (data?.upload_id) {
      activeUploadIds.delete(String(data.upload_id));
    }
    const allDone = activeUploadIds.size === 0;
    batch(() => {
      if (allDone) {
        fileStore.isUploadingHost.value = false;
      }
      fileStore.uploadError.value = data.message || "Upload failed";
      appendUploadLogs(`[${nowStr}] [ERROR] Upload failed: ${data.message || "Unknown error"}`);
    });
  };

  let initializedOpen = false;
  const handleWsOpen = () => {
    if (!initializedOpen) {
      initializedOpen = true;
      if (fileStore.isLoading.value) return;
    }
    void actions.fetchList();
    void actions.fetchHostConfigs();
  };

  ws.on("ws/open", handleWsOpen);
  ws.on("host/upload-progress", handleProgress);
  ws.on("host/upload-complete", handleComplete);
  ws.on("host/upload-error", handleError);

  return () => {
    ws.off("ws/open", handleWsOpen);
    ws.off("host/upload-progress", handleProgress);
    ws.off("host/upload-complete", handleComplete);
    ws.off("host/upload-error", handleError);
  };
};
