import { createEffect, onCleanup } from "solid-js";
import ws from "@/lib/ws";
import { createAutocompleteActions } from "./autocompleteActions";
import { createDialogSignals, createInputSignals, createTreeSignals, type DialogSignals, type InputSignals, type TreeSignals } from "./pickerSignals";
import { createTreeActions, loadNodeChildren } from "./treeActions";
import type { BrowseDirEntry, FolderPickerModalProps, FolderPickerState } from "./types";

function createFolderAction(tree: TreeSignals, input: InputSignals, ui: DialogSignals) {
  return async (): Promise<void> => {
    const parent = tree.selectedPath();
    const name = ui.newFolderName().trim();
    if (!parent || !name) return;
    ui.setCreatingFolder(true);
    ui.setError("");
    const res = await ws.request("settings/browse-mkdir", { parent, name });
    ui.setCreatingFolder(false);
    if (!res || res.status !== "ok") {
      ui.setError(String(res?.message || "Failed to create folder"));
      return;
    }
    ui.setNewFolderName("");
    ui.setShowNewFolder(false);
    await loadNodeChildren(parent, tree, input);
    const createdPath = String(res.path || "");
    if (createdPath) {
      tree.setSelectedPath(createdPath);
      input.setPathInput(createdPath);
    }
  };
}

function createNodeHelpers(
  props: FolderPickerModalProps,
  tree: TreeSignals,
  input: InputSignals,
  ui: DialogSignals,
  refreshTree: () => Promise<void>
) {
  const selectNode = (entry: BrowseDirEntry) => {
    tree.setSelectedPath(entry.path);
    input.setPathInput(entry.path);
    input.setAcOpen(false);
  };
  const toggleShowHidden = async () => {
    input.setShowHidden(!input.showHidden());
    await refreshTree();
  };
  const createFolder = createFolderAction(tree, input, ui);
  const confirmSelection = () => {
    const target = tree.selectedPath().trim() || input.pathInput().trim();
    if (!target) return;
    props.onSelect(target);
    props.onClose();
  };
  return { selectNode, toggleShowHidden, createFolder, confirmSelection };
}

function bindModalEffects(
  props: FolderPickerModalProps,
  tree: TreeSignals,
  input: InputSignals,
  ui: DialogSignals,
  openTarget: (p: string, fallback?: boolean) => Promise<void>,
  clearAcTimer: () => void
): void {
  createEffect(() => {
    if (!props.open) return;
    const initial = (props.initialPath || "").trim();
    ui.setShowNewFolder(false);
    ui.setNewFolderName("");
    input.setAcOpen(false);
    tree.setSelectedPath(initial);
    input.setPathInput(initial);
    void openTarget(initial, true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      window.removeEventListener("keydown", onKeyDown);
      clearAcTimer();
    });
  });
}

export function useFolderPicker(props: FolderPickerModalProps): FolderPickerState {
  const tree = createTreeSignals();
  const input = createInputSignals();
  const ui = createDialogSignals();
  const treeAct = createTreeActions(tree, input, ui);
  const acAct = createAutocompleteActions(tree, input, treeAct.openAndExpandTarget);
  const extra = createNodeHelpers(props, tree, input, ui, treeAct.refreshTree);
  bindModalEffects(props, tree, input, ui, treeAct.openAndExpandTarget, acAct.clearAcTimer);
  return { ...tree, ...input, ...ui, ...treeAct, ...acAct, ...extra };
}
