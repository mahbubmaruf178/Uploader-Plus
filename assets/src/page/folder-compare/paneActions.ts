import { batch, type Accessor, type Setter } from "solid-js";
import { showConfirm, showPrompt } from "@/lib/dialog";
import type { PaneEntry, PaneSource } from "./diff";
import type { BreadcrumbNode } from "./persistence";
import { createPaneFolder, deletePaneEntry, renamePaneEntry } from "./transferService";
import type { AccountOption, PaneSide } from "./types";

interface PaneStateAccess {
  accountOptions: Accessor<AccountOption[]>;
  leftSource: Accessor<PaneSource>;
  setLeftSource: Setter<PaneSource>;
  rightSource: Accessor<PaneSource>;
  setRightSource: Setter<PaneSource>;
  leftStack: Accessor<BreadcrumbNode[]>;
  setLeftStack: Setter<BreadcrumbNode[]>;
  rightStack: Accessor<BreadcrumbNode[]>;
  setRightStack: Setter<BreadcrumbNode[]>;
  lockstep: Accessor<boolean>;
  setSelectedKeys: Setter<Set<string>>;
  loadPane: (side: PaneSide, noCache?: boolean) => Promise<void>;
  showToast: (text: string, kind?: "ok" | "error" | "info") => void;
}

export function createPaneNavigation(s: PaneStateAccess) {
  const currentFolder = (side: PaneSide) => {
    const stack = side === "left" ? s.leftStack() : s.rightStack();
    return stack[stack.length - 1] || { id: "", name: "Root" };
  };

  const handleSelectSource = (side: PaneSide, val: string) => {
    const found = s.accountOptions().find((o) => o.value === val);
    if (!found) return;
    batch(() => {
      s.setSelectedKeys(new Set<string>());
      if (side === "left") {
        s.setLeftSource(found.source);
        s.setLeftStack([{ id: "", name: "Root" }]);
      } else {
        s.setRightSource(found.source);
        s.setRightStack([{ id: "", name: "Root" }]);
      }
    });
    void s.loadPane(side, false);
  };

  const handleSwapPanes = () => {
    batch(() => {
      const ls = s.leftSource();
      const lst = s.leftStack();
      s.setSelectedKeys(new Set<string>());
      s.setLeftSource(s.rightSource());
      s.setLeftStack(s.rightStack());
      s.setRightSource(ls);
      s.setRightStack(lst);
    });
    void s.loadPane("left", false);
    void s.loadPane("right", false);
  };

  const navigatePaneToFolder = (
    side: PaneSide,
    entry: PaneEntry,
    linkedPeer?: PaneEntry | null
  ) => {
    if (!entry.isFolder) return;
    const syncPeer = s.lockstep() && Boolean(linkedPeer?.isFolder);
    batch(() => {
      s.setSelectedKeys(new Set<string>());
      if (side === "left") {
        s.setLeftStack((prev) => [...prev, { id: entry.id, name: entry.name }]);
        if (syncPeer && linkedPeer) {
          s.setRightStack((prev) => [...prev, { id: linkedPeer.id, name: linkedPeer.name }]);
        }
      } else {
        s.setRightStack((prev) => [...prev, { id: entry.id, name: entry.name }]);
        if (syncPeer && linkedPeer) {
          s.setLeftStack((prev) => [...prev, { id: linkedPeer.id, name: linkedPeer.name }]);
        }
      }
    });
    void s.loadPane(side, false);
    if (syncPeer) void s.loadPane(side === "left" ? "right" : "left", false);
  };

  const navigateUp = (side: PaneSide) => {
    const stack = side === "left" ? s.leftStack() : s.rightStack();
    if (stack.length <= 1) return;
    const otherStack = side === "left" ? s.rightStack() : s.leftStack();
    const syncPeer = s.lockstep() && otherStack.length > 1;
    batch(() => {
      s.setSelectedKeys(new Set<string>());
      if (side === "left") {
        s.setLeftStack(stack.slice(0, -1));
        if (syncPeer) s.setRightStack(otherStack.slice(0, -1));
      } else {
        s.setRightStack(stack.slice(0, -1));
        if (syncPeer) s.setLeftStack(otherStack.slice(0, -1));
      }
    });
    void s.loadPane(side, false);
    if (syncPeer) void s.loadPane(side === "left" ? "right" : "left", false);
  };

  const jumpBreadcrumb = (side: PaneSide, idx: number) => {
    batch(() => {
      s.setSelectedKeys(new Set<string>());
      if (side === "left") s.setLeftStack(s.leftStack().slice(0, idx + 1));
      else s.setRightStack(s.rightStack().slice(0, idx + 1));
    });
    void s.loadPane(side, false);
  };

  return {
    currentFolder,
    handleSelectSource,
    handleSwapPanes,
    navigatePaneToFolder,
    navigateUp,
    jumpBreadcrumb,
  };
}

export function createPaneItemOps(s: PaneStateAccess, currentFolder: (side: PaneSide) => BreadcrumbNode) {
  const paneInfo = (side: PaneSide) => ({
    src: side === "left" ? s.leftSource() : s.rightSource(),
    cur: currentFolder(side),
  });

  const handleCreateFolder = async (side: PaneSide) => {
    const { src, cur } = paneInfo(side);
    const name = await showPrompt({
      title: `New Folder (${side === "left" ? "Left" : "Right"} Pane)`,
      message: "Enter a folder name to create:",
      placeholder: "e.g. Backups",
      confirmText: "Create Folder",
    });
    if (!name || !name.trim()) return;
    try {
      const res = await createPaneFolder(src, cur.id, name);
      if (res.ok) {
        s.showToast(`Created folder "${name.trim()}"`, "ok");
        void s.loadPane(side, true);
      } else {
        s.showToast(res.message || "Failed to create folder", "error");
      }
    } catch (err: any) {
      s.showToast(err?.message || "Failed to create folder", "error");
    }
  };

  const handleRenameItem = async (side: PaneSide, entry: PaneEntry) => {
    const { src, cur } = paneInfo(side);
    const nextName = await showPrompt({
      title: `Rename ${entry.isFolder ? "Folder" : "File"}`,
      message: `Rename "${entry.name}" to:`,
      defaultValue: entry.name,
      confirmText: "Rename",
    });
    if (!nextName || !nextName.trim() || nextName.trim() === entry.name) return;
    try {
      const res = await renamePaneEntry(src, cur.id, entry, nextName);
      if (res.ok) {
        s.showToast(`Renamed to "${nextName.trim()}"`, "ok");
        void s.loadPane(side, true);
      } else {
        s.showToast(res.message || "Rename failed", "error");
      }
    } catch (err: any) {
      s.showToast(err?.message || "Rename failed", "error");
    }
  };

  const handleDeleteSingle = async (side: PaneSide, entry: PaneEntry) => {
    const { src, cur } = paneInfo(side);
    const ok = await showConfirm({
      title: `Delete ${entry.isFolder ? "Folder" : "File"}?`,
      message: `Permanently delete "${entry.name}" from the ${side === "left" ? "Left" : "Right"} pane?`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const deleted = await deletePaneEntry(src, cur.id, entry);
      if (deleted) {
        s.showToast(`Deleted "${entry.name}"`, "ok");
        void s.loadPane(side, true);
      } else {
        s.showToast(`Failed to delete "${entry.name}"`, "error");
      }
    } catch (err: any) {
      s.showToast(err?.message || "Delete failed", "error");
    }
  };

  return { handleCreateFolder, handleRenameItem, handleDeleteSingle };
}
