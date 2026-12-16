import { Show, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import TopHeader from "./components/TopHeader";
import UploadFilters from "./components/UploadFilters";
import UploadTable from "./components/UploadTable";
import UploadInspector from "./components/UploadInspector";
import ContextMenu from "./components/ContextMenu";
import NewUploadModal from "./components/NewUploadModal";
import UploadLimitsModal from "./components/UploadLimitsModal";
import {
  initWebSocketListeners,
  contextMenuSignal,
  showLimitsModalSignal,
  toastSignal,
  errorSignal,
} from "./signals";

export default function UploadManagerPage(): JSX.Element {
  // Initialize WebSocket streams and listeners
  onMount(() => {
    const cleanupWs = initWebSocketListeners();

    const closeContextMenu = () => {
      if (contextMenuSignal.value) {
        contextMenuSignal.value = null;
      }
    };
    window.addEventListener("click", closeContextMenu);

    onCleanup(() => {
      cleanupWs();
      window.removeEventListener("click", closeContextMenu);
    });
  });

  return (
    <div class="text-slate-100 h-full flex overflow-hidden relative">
      <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Header */}
        <TopHeader />

        {/* Filter & Search Bar */}
        <UploadFilters />

        {/* Main Upload List Container */}
        <div class="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 sm:py-6 min-h-0 scrollbar-thin">
          <Show when={toastSignal.value}>
            {(toast) => (
              <div
                class={`mb-4 p-3.5 rounded-xl border flex items-center justify-between text-xs font-semibold shadow-md animate-fadeIn ${
                  toast().type === "error"
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                    : toast().type === "info"
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                }`}
              >
                <div class="flex items-center gap-2">
                  <span>
                    {toast().type === "error"
                      ? Icons.alertTriangle("w-4 h-4 text-rose-400")
                      : toast().type === "info"
                        ? Icons.info("w-4 h-4 text-amber-400")
                        : Icons.checkCircle("w-4 h-4 text-emerald-400")}
                  </span>
                  <span>{toast().message}</span>
                </div>
                <button
                  onClick={() => {
                    toastSignal.value = null;
                  }}
                  class="p-1 hover:bg-white/10 rounded cursor-pointer"
                >
                  {Icons.close("w-3.5 h-3.5")}
                </button>
              </div>
            )}
          </Show>

          <Show when={errorSignal.value}>
            <div class="mb-4 bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 flex items-center justify-between animate-fadeIn">
              <div class="flex items-center gap-3">
                <span class="text-rose-400">{Icons.alertTriangle("w-4 h-4")}</span>
                <span class="text-xs text-rose-300 font-medium">{errorSignal.value}</span>
              </div>
              <button
                onClick={() => {
                  errorSignal.value = null;
                }}
                class="text-rose-400 hover:text-rose-200 p-1 cursor-pointer"
              >
                {Icons.close("w-3.5 h-3.5")}
              </button>
            </div>
          </Show>

          <div class="space-y-6">
            {/* Unified Upload Queue & History Table Card */}
            <ErrorBoundary name="UploadTable" variant="inline">
              <UploadTable />
            </ErrorBoundary>
          </div>
        </div>
      </div>

      {/* Right-Click Context Menu */}
      <ErrorBoundary name="UploadContextMenu" variant="silent">
        <ContextMenu />
      </ErrorBoundary>

      {/* Side Inspector Drawer */}
      <ErrorBoundary name="UploadInspector" variant="inline">
        <UploadInspector />
      </ErrorBoundary>

      {/* New Upload Modal */}
      <ErrorBoundary name="NewUploadModal" variant="inline">
        <NewUploadModal />
      </ErrorBoundary>

      {/* Upload Limits Modal */}
      <Show when={showLimitsModalSignal.value}>
        <ErrorBoundary name="UploadLimitsModal" variant="inline">
          <UploadLimitsModal />
        </ErrorBoundary>
      </Show>
    </div>
  );
}
