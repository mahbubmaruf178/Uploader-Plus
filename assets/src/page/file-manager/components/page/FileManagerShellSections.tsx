import { Show, type JSX } from "solid-js";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { fileStore } from "../../signals";
import FileHeader from "../FileHeader";
import FileList from "../FileList";
import FileInspector from "../FileInspector";
import ContextMenu from "../ContextMenu";
import HostUploadModal from "../HostUploadModal";
import FileModals from "../FileModals";
import BatchActionBar from "../BatchActionBar";
import { ListErrorBanner } from "./FileManagerOverlays";

function FileListLoadingFallback(): JSX.Element {
  return (
    <div class="flex flex-col items-center justify-center py-24 space-y-4">
      <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500" />
      <p class="text-slate-500 animate-pulse">Loading files...</p>
    </div>
  );
}

export function FileManagerContent(): JSX.Element {
  return (
    <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
      <FileHeader />
      <div class="flex-1 overflow-y-auto px-3.5 sm:px-6 pb-6 min-h-0 scrollbar-thin">
        <ListErrorBanner />
        <Show when={!fileStore.isLoading.value} fallback={<FileListLoadingFallback />}>
          <ErrorBoundary name="FileList" resetKey={fileStore.currentPath.value} variant="inline">
            <FileList />
          </ErrorBoundary>
        </Show>
      </div>
    </div>
  );
}

export function FileManagerSidePanels(): JSX.Element {
  return (
    <>
      <ErrorBoundary name="FileInspector" resetKey={fileStore.currentPath.value} variant="inline">
        <FileInspector />
      </ErrorBoundary>
      <ErrorBoundary name="BatchActionBar" variant="silent">
        <BatchActionBar />
      </ErrorBoundary>
      <ErrorBoundary name="FileContextMenu" variant="silent">
        <ContextMenu />
      </ErrorBoundary>
      <ErrorBoundary name="HostUploadModal" variant="inline">
        <HostUploadModal />
      </ErrorBoundary>
      <ErrorBoundary name="FileModals" variant="inline">
        <FileModals />
      </ErrorBoundary>
    </>
  );
}
