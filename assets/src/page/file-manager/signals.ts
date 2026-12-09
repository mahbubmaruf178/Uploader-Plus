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
        if (f.type === "folder") return false;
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

// --- Action Methods ---

export const actions = {
  fetchList: async (path: string = fileStore.currentPath.value): Promise<void> => {
    fileStore.isLoading.value = true;
    try {
      const res = await filemanagerGroup.get("list", { path });
      const items: LocalFileEntry[] = res?.files || [];

      batch(() => {
        fileStore.files.value = items;
        fileStore.selectedFile.value = null;
        fileStore.selectedFiles.value = [];
        if (res?.path !== undefined) {
          fileStore.currentPath.value = res.path || "";
        }
      });
    } catch (e) {
      console.error("Failed to load files:", e);
    } finally {
      fileStore.isLoading.value = false;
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
      if (res && res.status && res.status !== "ok") {
        throw new Error(res.message || "Batch delete failed");
      }
      batch(() => {
        fileStore.selectedFiles.value = [];
        fileStore.selectedFile.value = null;
      });
      await actions.fetchList(fileStore.currentPath.value);
      actions.showToast(`Deleted ${res?.deleted || names.length} item(s)`, "success");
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
    fileStore.toast.value = { message, type };
    setTimeout(() => {
      fileStore.toast.value = null;
    }, 4000);
  },

  openFolder: (name: string) => {
    const next = joinPath(fileStore.currentPath.value, name);
    batch(() => {
      fileStore.backStack.value = [...fileStore.backStack.value, fileStore.currentPath.value];
      fileStore.currentPath.value = next;
    });
  },

  goUp: () => {
    const curr = fileStore.currentPath.value;
    if (!curr || curr === ".") return;
    const parts = curr.replace(/\\/g, "/").split("/").filter(Boolean);
    parts.pop();
    const up = parts.join("/");

    batch(() => {
      fileStore.backStack.value = [...fileStore.backStack.value, curr];
      fileStore.currentPath.value = up;
    });
  },

  goBack: () => {
    const stack = fileStore.backStack.value;
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];

    batch(() => {
      fileStore.currentPath.value = prev;
      fileStore.backStack.value = stack.slice(0, -1);
    });
  },

  goHome: () => {
    batch(() => {
      fileStore.backStack.value = [...fileStore.backStack.value, fileStore.currentPath.value];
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
        fileStore.uploadLogs.value = [
          ...fileStore.uploadLogs.value,
          `[${now}] [START] Dispatching ${targets.length} upload task(s) across configured hosts: ${targets
            .map((t) => `${t.label}${t.title ? ` (${t.title})` : ""}`)
            .join(", ")}`,
        ];
      });

      targets.forEach((t) => {
        ws.send("host/upload", {
          hostname: t.hostname,
          title: t.title,
          folder_id: modal.folderID || "",
          file_path: modal.filePath,
        });
      });
      setTimeout(() => {
        actions.closeHostUpload();
      }, 300);
      return;
    }

    batch(() => {
      fileStore.isUploadingHost.value = true;
      fileStore.uploadLogs.value = [
        ...fileStore.uploadLogs.value,
        `[${now}] [START] Connecting to ${meta.label.toUpperCase()}${
          modal.accountTitle ? ` [${modal.accountTitle}]` : ""
        }${modal.folderID ? ` (folder: ${modal.folderID})` : ""} upload server...`,
        `[${now}] [STREAM] Preparing streaming payload...`,
      ];
    });

    const uploadPath =
      modal.filePath ||
      modal.item?.path ||
      joinPath(fileStore.currentPath.value, modal.item?.name || "");
    ws.send("host/upload", {
      hostname: modal.hostname,
      title: modal.accountTitle || "",
      folder_id: modal.folderID || "",
      file_path: uploadPath,
    });

    setTimeout(() => {
      actions.closeHostUpload();
    }, 300);
  },

  closeHostUpload: () => {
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

  const handleProgress = (data: any) => {
    if (!fileStore.hostUploadModal.value.open) return;
    const nowTs = Date.now();
    const nowStr = new Date().toLocaleTimeString();

    batch(() => {
      fileStore.activeUploadProgress.value = {
        percent: data.percent,
        uploaded: data.uploaded,
        total: data.total,
        speed: data.speed,
      };

      if (nowTs - lastProgressLogTime > 2000 || data.percent >= 100) {
        lastProgressLogTime = nowTs;
        const speedStr = data.speed ? `${formatBytes(data.speed)}/s` : "calculating...";
        const logLine = `[${nowStr}] [PROGRESS] ${data.percent.toFixed(1)}% | ${formatBytes(
          data.uploaded
        )} / ${formatBytes(data.total)} | ${speedStr}`;
        fileStore.uploadLogs.value = [...fileStore.uploadLogs.value, logLine];
      }
    });
  };

  const handleComplete = (data: any) => {
    if (!fileStore.hostUploadModal.value.open) return;
    const nowStr = new Date().toLocaleTimeString();

    const res = data.result || {};
    let url = "";
    if (typeof res === "string") {
      url = res;
    } else if (res.result && res.result.url) {
      url = res.result.url;
    } else if (res.url) {
      url = res.url;
    } else if (res.result && res.result.file_id) {
      url = `https://streamtape.com/v/${res.result.file_id}`;
    }

    batch(() => {
      fileStore.isUploadingHost.value = false;
      fileStore.uploadResult.value =
        typeof res === "object" && res !== null
          ? { ...res, formattedUrl: url }
          : { value: res, formattedUrl: url };
      fileStore.uploadLogs.value = [
        ...fileStore.uploadLogs.value,
        `[${nowStr}] [SUCCESS] File streaming completed successfully!`,
        url
          ? `[${nowStr}] [LINK] Video Watch URL: ${url}`
          : `[${nowStr}] [RESPONSE] ${JSON.stringify(res)}`,
      ];
    });
  };

  const handleError = (data: any) => {
    if (!fileStore.hostUploadModal.value.open) return;
    const nowStr = new Date().toLocaleTimeString();
    batch(() => {
      fileStore.isUploadingHost.value = false;
      fileStore.uploadError.value = data.message || "Upload failed";
      fileStore.uploadLogs.value = [
        ...fileStore.uploadLogs.value,
        `[${nowStr}] [ERROR] Upload failed: ${data.message || "Unknown error"}`,
      ];
    });
  };

  const handleWsOpen = () => {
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
