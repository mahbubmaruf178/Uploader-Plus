/**
 * File listing, selection, CRUD, browser download, and batch-delete actions.
 */

import { batch } from "@/lib/signal";
import { getDownloadUrl, joinPath } from "./helpers";
import {
  fileStore,
  filemanagerGroup,
  normalizeRelativePath,
  showToast,
  type FileModalState,
  type LocalFileEntry,
} from "./state";

let fetchSeq = 0;

export const openModal = (type: FileModalState["type"], data: any = null): void => {
  fileStore.modalState.value = { open: true, type, data };
};

export const closeModal = (): void => {
  fileStore.modalState.value = { open: false, type: null, data: null };
};

export const fetchList = async (path: string = fileStore.currentPath.value): Promise<void> => {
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
      showToast(`Failed to open folder: ${msg}`, "error");
      return;
    }
    const rawItems: LocalFileEntry[] = Array.isArray(res.files) ? res.files : [];
    const items: LocalFileEntry[] = rawItems.map((item) => {
      const parsed = item.date ? new Date(item.date).getTime() : 0;
      return {
        ...item,
        _mtimeMs: Number.isFinite(parsed) ? parsed : 0,
      };
    });
    const nextPath = res.path !== undefined ? normalizeRelativePath(res.path) : reqPath;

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
    showToast(`Failed to load files: ${msg}`, "error");
  } finally {
    if (seq === fetchSeq) {
      fileStore.isLoading.value = false;
    }
  }
};

export const apiAction = async (action: string, params: Record<string, any>): Promise<void> => {
  fileStore.isLoading.value = true;
  try {
    const res = await filemanagerGroup.get(action, {
      path: fileStore.currentPath.value,
      ...params,
    });
    if (res && res.status && res.status !== "ok") {
      throw new Error(res.message || `Operation "${action}" failed`);
    }
    await fetchList(fileStore.currentPath.value);
  } finally {
    fileStore.isLoading.value = false;
  }
};

export const rename = (oldName: string, newName: string) =>
  apiAction("rename", { oldName, newName });

export const removeItem = (name: string) => apiAction("delete", { name });

export const mkdir = (name: string) => apiAction("mkdir", { name });

export const toggleSelect = (name: string): void => {
  const set = new Set(fileStore.selectedFiles.value);
  if (set.has(name)) {
    set.delete(name);
  } else {
    set.add(name);
  }
  fileStore.selectedFiles.value = Array.from(set);
};

export const selectAll = (): void => {
  fileStore.selectedFiles.value = fileStore.visibleFiles.value.map((f) => f.name);
};

export const clearSelection = (): void => {
  fileStore.selectedFiles.value = [];
};

export const toggleSelectAll = (): void => {
  if (fileStore.isAllSelected.value) {
    clearSelection();
  } else {
    selectAll();
  }
};

export const downloadItem = (item: LocalFileEntry): void => {
  const fullPath = joinPath(fileStore.currentPath.value, item.name);
  const link = document.createElement("a");
  link.href = getDownloadUrl(fullPath);
  link.download = item.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const batchDelete = async (): Promise<void> => {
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
    await fetchList(fileStore.currentPath.value);
    const failedCount = Number(res?.failed || 0);
    const deletedCount = Number(res?.deleted ?? names.length - failedCount);
    if (res?.status === "partial" || failedCount > 0) {
      const firstErr =
        Array.isArray(res?.errors) && res.errors.length > 0 ? ` (${res.errors[0]})` : "";
      showToast(`Deleted ${deletedCount} item(s), ${failedCount} failed${firstErr}`, "warning");
    } else {
      showToast(`Deleted ${deletedCount} item(s)`, "success");
    }
  } catch (err: any) {
    console.error("Batch delete failed:", err);
    showToast(`Batch delete failed: ${err?.message || err}`, "error");
  } finally {
    fileStore.isLoading.value = false;
    closeModal();
  }
};
