/**
 * Directory navigation, sorting, and context-menu actions for the Local File Explorer.
 */

import { batch } from "@/lib/signal";
import { joinPath } from "./helpers";
import {
  fileStore,
  normalizeRelativePath,
  pushBackStack,
  type LocalFileEntry,
} from "./state";
import { fetchHostConfigs } from "./uploadActions";

export const toggleSort = (key: "name" | "date" | "size"): void => {
  if (fileStore.sortKey.value === key) {
    fileStore.sortDir.value = fileStore.sortDir.value === "asc" ? "desc" : "asc";
  } else {
    batch(() => {
      fileStore.sortKey.value = key;
      fileStore.sortDir.value = "asc";
    });
  }
};

export const navigateToPath = (targetPath: string): void => {
  const next = normalizeRelativePath(targetPath);
  const curr = normalizeRelativePath(fileStore.currentPath.value);
  if (next === curr) return;
  batch(() => {
    pushBackStack(curr);
    fileStore.query.value = "";
    fileStore.currentPath.value = next;
  });
};

export const openFolder = (name: string): void => {
  const next = normalizeRelativePath(joinPath(fileStore.currentPath.value, name));
  batch(() => {
    pushBackStack(normalizeRelativePath(fileStore.currentPath.value));
    fileStore.query.value = "";
    fileStore.currentPath.value = next;
  });
};

export const goUp = (): void => {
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
};

export const goBack = (): void => {
  const stack = fileStore.backStack.value;
  if (stack.length === 0) return;
  const prev = normalizeRelativePath(stack[stack.length - 1]);

  batch(() => {
    fileStore.query.value = "";
    fileStore.currentPath.value = prev;
    fileStore.backStack.value = stack.slice(0, -1);
  });
};

export const goHome = (): void => {
  const curr = normalizeRelativePath(fileStore.currentPath.value);
  if (!curr) return;
  batch(() => {
    pushBackStack(curr);
    fileStore.query.value = "";
    fileStore.currentPath.value = "";
  });
};

export const openMenu = (e: MouseEvent, item: LocalFileEntry): void => {
  e.preventDefault();
  e.stopPropagation();
  if (!fileStore.hostConfigs.value || Object.keys(fileStore.hostConfigs.value).length === 0) {
    void fetchHostConfigs();
  }
  fileStore.menu.value = { open: true, x: e.clientX, y: e.clientY, item };
};

export const closeMenu = (): void => {
  fileStore.menu.value = { ...fileStore.menu.value, open: false };
};
