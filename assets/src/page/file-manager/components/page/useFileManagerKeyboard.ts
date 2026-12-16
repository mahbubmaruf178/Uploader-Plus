import { onCleanup, onMount } from "solid-js";
import { actions, fileStore } from "../../signals";

function isEditableTarget(target: HTMLElement | null): boolean {
  const tag = target?.tagName?.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);
}

function handleRenameShortcut(e: KeyboardEvent): void {
  const selected = fileStore.selectedItems.value;
  const single =
    selected.length === 1
      ? selected[0]
      : selected.length === 0
        ? fileStore.selectedFile.value
        : null;
  if (!single) return;
  e.preventDefault();
  actions.openModal("rename", single);
}

function handleDeleteShortcut(e: KeyboardEvent): void {
  const selected = fileStore.selectedItems.value;
  if (selected.length === 1) {
    e.preventDefault();
    actions.openModal("delete", selected[0]);
  } else if (selected.length > 1) {
    e.preventDefault();
    actions.openModal("batchDelete");
  } else if (fileStore.selectedFile.value) {
    e.preventDefault();
    actions.openModal("delete", fileStore.selectedFile.value);
  }
}

export function useFileManagerKeyboard(): void {
  onMount(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (fileStore.modalState.value.open || fileStore.hostUploadModal.value.open) return;
      if (isEditableTarget(e.target as HTMLElement | null)) return;
      if (e.key === "F2") handleRenameShortcut(e);
      else if (e.key === "Delete") handleDeleteShortcut(e);
    };
    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });
}
