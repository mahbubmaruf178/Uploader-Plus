import { Show, createEffect, createSignal, onCleanup, untrack, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import FileHeader from "./components/FileHeader";
import FileList from "./components/FileList";
import FileInspector from "./components/FileInspector";
import ContextMenu from "./components/ContextMenu";
import HostUploadModal from "./components/HostUploadModal";
import FileModals from "./components/FileModals";
import BatchActionBar from "./components/BatchActionBar";
import { fileStore, actions, initWebSocketListeners } from "./signals";

export function FileManagerPage(): JSX.Element {
  const [isDragging, setIsDragging] = createSignal(false);
  let dragCounter = 0;

  createEffect(() => {
    void fileStore.currentPath.value;
    const cleanup = untrack(() => initWebSocketListeners());
    onCleanup(cleanup);
  });

  // Drag and drop handlers
  const handleDragEnter = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter++;
    if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter--;
    if (dragCounter <= 0) {
      dragCounter = 0;
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounter = 0;

    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;

    fileStore.isLoading.value = true;
    let uploadedCount = 0;
    const targetDir = fileStore.currentPath.value || ".";

    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("path", targetDir);

      try {
        const resp = await fetch("/api/upload", {
          method: "POST",
          headers: window.__UP_SESSION_TOKEN__
            ? { "X-Auth-Token": window.__UP_SESSION_TOKEN__ }
            : {},
          body: formData,
        });
        if (resp.ok) {
          uploadedCount++;
        }
      } catch (err) {
        console.error("Drop upload error:", err);
      }
    }

    fileStore.isLoading.value = false;
    await actions.fetchList(targetDir);
    if (uploadedCount > 0) {
      actions.showToast(`Uploaded ${uploadedCount} dropped item(s) to folder`, "success");
    } else {
      actions.showToast("Failed to upload dropped files", "error");
    }
  };

  return (
    <div
      class="text-slate-100 h-full flex selection:bg-indigo-500/30 overflow-hidden relative"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={(e) => void handleDrop(e)}
    >
      {/* Drag & Drop Visual Overlay */}
      <Show when={isDragging()}>
        <div class="absolute inset-0 z-50 bg-indigo-950/80 backdrop-blur-md border-4 border-dashed border-indigo-500 flex flex-col items-center justify-center p-6 pointer-events-none animate-fadeIn">
          <div class="w-20 h-20 rounded-3xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 mb-4 animate-bounce">
            {Icons.cloudUpload("w-10 h-10")}
          </div>
          <h3 class="text-xl font-bold text-white mb-1">Drop files here to upload</h3>
          <p class="text-sm text-indigo-300 font-mono">
            Destination:{" "}
            {fileStore.currentPath.value ? `/${fileStore.currentPath.value}` : "Default Downloads"}
          </p>
        </div>
      </Show>

      {/* Toast Notification Alert */}
      <Show when={fileStore.toast.value}>
        {(toast) => (
          <div class="fixed top-5 right-5 z-50 animate-slideDown select-none">
            <div
              class={`px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-semibold border ${
                toast().type === "success"
                  ? "bg-emerald-950/90 text-emerald-300 border-emerald-500/40"
                  : toast().type === "error"
                    ? "bg-rose-950/90 text-rose-300 border-rose-500/40"
                    : "bg-slate-900/90 text-slate-200 border-indigo-500/30"
              }`}
            >
              <span class="inline-flex">
                {toast().type === "success"
                  ? Icons.checkCircle("w-4 h-4")
                  : toast().type === "error"
                    ? Icons.alertTriangle("w-4 h-4")
                    : Icons.info("w-4 h-4")}
              </span>
              <span>{toast().message}</span>
            </div>
          </div>
        )}
      </Show>

      {/* Main Content Area (Left side) */}
      <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <FileHeader />

        <div class="flex-1 overflow-y-auto px-3.5 sm:px-6 pb-6 min-h-0 scrollbar-thin">
          <Show
            when={!fileStore.isLoading.value}
            fallback={
              <div class="flex flex-col items-center justify-center py-24 space-y-4">
                <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500" />
                <p class="text-slate-500 animate-pulse">Loading files...</p>
              </div>
            }
          >
            <ErrorBoundary
              name="FileList"
              resetKey={fileStore.currentPath.value}
              variant="inline"
            >
              <FileList />
            </ErrorBoundary>
          </Show>
        </div>
      </div>

      {/* File Inspector Panel (Right side) */}
      <ErrorBoundary
        name="FileInspector"
        resetKey={fileStore.currentPath.value}
        variant="inline"
      >
        <FileInspector />
      </ErrorBoundary>

      {/* Floating Multi-Select Batch Actions */}
      <ErrorBoundary name="BatchActionBar" variant="silent">
        <BatchActionBar />
      </ErrorBoundary>

      {/* Modals and Popups */}
      <ErrorBoundary name="FileContextMenu" variant="silent">
        <ContextMenu />
      </ErrorBoundary>
      <ErrorBoundary name="HostUploadModal" variant="inline">
        <HostUploadModal />
      </ErrorBoundary>
      <ErrorBoundary name="FileModals" variant="inline">
        <FileModals />
      </ErrorBoundary>
    </div>
  );
}

export { FileManagerPage as FileManager };
export default FileManagerPage;
