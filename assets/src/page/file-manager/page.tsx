import { createEffect, on, onCleanup, onMount, type JSX } from "solid-js";
import { actions, fileStore, initWebSocketListeners } from "./signals";
import { useFileManagerKeyboard } from "./components/page/useFileManagerKeyboard";
import { useDropUpload } from "./components/page/useDropUpload";
import { DragDropOverlay, FileManagerToast } from "./components/page/FileManagerOverlays";
import {
  FileManagerContent,
  FileManagerSidePanels,
} from "./components/page/FileManagerShellSections";

export function FileManagerPage(): JSX.Element {
  const drop = useDropUpload();
  let cleanupWs: (() => void) | undefined;

  useFileManagerKeyboard();
  onMount(() => {
    cleanupWs = initWebSocketListeners();
  });
  onCleanup(() => cleanupWs?.());

  createEffect(
    on(() => fileStore.currentPath.value, (path) => void actions.fetchList(path), { defer: true })
  );

  return (
    <div
      class="text-slate-100 h-full flex selection:bg-indigo-500/30 overflow-hidden relative"
      onDragEnter={drop.onDragEnter}
      onDragLeave={drop.onDragLeave}
      onDragOver={drop.onDragOver}
      onDrop={(e) => void drop.onDrop(e)}
    >
      <DragDropOverlay visible={drop.isDragging()} />
      <FileManagerToast />
      <FileManagerContent />
      <FileManagerSidePanels />
    </div>
  );
}

export { FileManagerPage as FileManager };
export default FileManagerPage;
