import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ListSkeleton } from "@/components/Skeleton";

import ws from "@/lib/ws";
import type { DownloadTask } from "@/types/app";

// Signals & State
import {
  tasksSignal,
  initialLoadedSignal,
  globalStatsSignal,
  filteredTasksComputed,
  statusCountsComputed,
  statusCountsSignal,
  categoryCountsSignal,
  categoryFilterSignal,
  statusFilterSignal,
  engineFilterSignal,
  searchQuerySignal,
  sortBySignal,
  toastSignal,
  showAddModalSignal,
  showLimitsModalSignal,
  deleteTargetSignal,
  refreshUrlTaskSignal,
  contextMenuSignal,
  fetchTasks,
} from "./signals";

// Subcomponents
import { TopHeader } from "./components/TopHeader";
import { TaskFilters } from "./components/TaskFilters";
import { TaskCard } from "./components/TaskCard";
import { TaskInspector } from "./components/TaskInspector";
import { ContextMenu } from "./components/ContextMenu";
import { AddDownloadModal } from "./components/AddDownloadModal";
import { LimitsModal } from "./components/LimitsModal";
import { RefreshUrlModal } from "./components/RefreshUrlModal";
import { DeleteConfirmModal } from "./components/DeleteConfirmModal";

export default function DownloadManagerPage(): JSX.Element {
  const PAGE_SIZE = 15;
  const [visibleCount, setVisibleCount] = createSignal(PAGE_SIZE);
  let containerRef: HTMLDivElement | undefined;

  const allTasks = () => tasksSignal.value || [];
  const filteredTasks = () => filteredTasksComputed.value || [];
  const statusCounts = () => statusCountsComputed.value || {};
  const activeStatus = () => statusFilterSignal.value;
  const activeDownloadingCount = () => statusCounts().DOWNLOADING || 0;

  // Reset pagination window when filters or sorting change
  const filterKey = createMemo(
    () =>
      `${categoryFilterSignal.value}-${statusFilterSignal.value}-${engineFilterSignal.value}-${searchQuerySignal.value}-${sortBySignal.value}`
  );

  createEffect(
    on(filterKey, () => {
      setVisibleCount(PAGE_SIZE);
      if (containerRef) {
        containerRef.scrollTop = 0;
      }
    })
  );

  // Handle scroll event for infinite pagination
  const handleScroll = (e: Event & { currentTarget: HTMLDivElement }) => {
    const el = e.currentTarget;
    if (!el) return;
    const scrollBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const total = filteredTasks().length;
    if (scrollBottom < 150 && visibleCount() < total) {
      setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, total));
    }
  };

  const displayedTasks = createMemo(() => filteredTasks().slice(0, visibleCount()));
  const hasMore = () => visibleCount() < filteredTasks().length;

  // Global window click handler to close ContextMenu + WebSocket Live Stream
  onMount(() => {
    const handleWindowClick = () => {
      if (contextMenuSignal.value) {
        contextMenuSignal.value = null;
      }
    };
    window.addEventListener("click", handleWindowClick);

    let silentRefreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSilentRefresh = () => {
      if (silentRefreshTimer !== null) clearTimeout(silentRefreshTimer);
      silentRefreshTimer = setTimeout(() => {
        silentRefreshTimer = null;
        void fetchTasks(true);
      }, 250);
    };

    const countsChanged = (
      prev: Record<string, number> | null | undefined,
      next: Record<string, number> | null | undefined
    ): boolean => {
      if (!next) return false;
      if (!prev) return true;
      for (const key of ["ALL", "DOWNLOADING", "QUEUED", "PAUSED", "COMPLETED", "FAILED"]) {
        if ((prev[key] || 0) !== (next[key] || 0)) return true;
      }
      return false;
    };

    const handleStreamUpdate = (data: any) => {
      if (data) {
        const prevCounts = statusCountsSignal.value;
        const didCountsChange = countsChanged(prevCounts, data.status_counts);

        if (data.status_counts) statusCountsSignal.value = data.status_counts;
        if (data.category_counts) categoryCountsSignal.value = data.category_counts;
        if (data.global) globalStatsSignal.value = data.global;

        const currentFilter = statusFilterSignal.value;
        if (currentFilter === "DOWNLOADING" || currentFilter === "QUEUED") {
          if (data.tasks) tasksSignal.value = data.tasks;
        } else {
          let activeTransitioned = false;
          if (currentFilter === "ALL" && Array.isArray(data.tasks)) {
            const activeMap = new Map<string, DownloadTask>(
              data.tasks.map((t: DownloadTask) => [t.id, t])
            );
            const currentTasks = tasksSignal.value || [];
            const currentIds = new Set(currentTasks.map((t) => t.id));
            let changed = false;
            const updated = currentTasks.map((t) => {
              if (activeMap.has(t.id)) {
                changed = true;
                return { ...t, ...activeMap.get(t.id) };
              }
              if (
                t.status === "DOWNLOADING" ||
                t.status === "STARTING" ||
                t.status === "RESUMING" ||
                t.status === "QUEUED"
              ) {
                activeTransitioned = true;
              }
              return t;
            });
            for (const id of activeMap.keys()) {
              if (!currentIds.has(id)) {
                activeTransitioned = true;
                break;
              }
            }
            if (changed) tasksSignal.value = updated;
          }

          if (didCountsChange || activeTransitioned) {
            scheduleSilentRefresh();
          }
        }
      }
    };

    const handleTaskProgress = (data: any) => {
      if (!data) return;
      if (Array.isArray(data.tasks) && data.tasks.length > 0) {
        const progressMap = new Map<string, any>(data.tasks.map((p: any) => [p.id, p]));
        let changed = false;
        const currentTasks = tasksSignal.value || [];
        const updated = currentTasks.map((t) => {
          if (progressMap.has(t.id)) {
            changed = true;
            const p = progressMap.get(t.id);
            return {
              ...t,
              progress: p.progress ?? t.progress,
              downloaded: p.downloaded ?? t.downloaded,
              size: p.size || t.size,
              speedDl: p.speedDl ?? t.speedDl,
              speedUl: p.speedUl ?? t.speedUl,
              eta: p.eta ?? t.eta,
              peersConnected: p.peersConnected ?? t.peersConnected,
              peersTotal: p.peersTotal ?? t.peersTotal,
              seeders: p.seeders ?? t.seeders,
            };
          }
          return t;
        });
        if (changed) {
          tasksSignal.value = updated;
        }
      }
    };

    const handleWsOpen = () => {
      void fetchTasks();
      ws.subscribe("downloads");
      ws.send("download/start_stream", {});
    };

    ws.on("download/start_stream", handleStreamUpdate);
    ws.on("download/stats", handleStreamUpdate);
    ws.on("download/task-progress", handleTaskProgress);
    ws.on("ws/open", handleWsOpen);

    // Initial fetch and subscribe to topic
    void fetchTasks();
    ws.subscribe("downloads");
    ws.send("download/start_stream", {});

    onCleanup(() => {
      if (silentRefreshTimer !== null) clearTimeout(silentRefreshTimer);
      window.removeEventListener("click", handleWindowClick);
      ws.off("download/start_stream", handleStreamUpdate);
      ws.off("download/stats", handleStreamUpdate);
      ws.off("download/task-progress", handleTaskProgress);
      ws.off("ws/open", handleWsOpen);
      ws.unsubscribe("downloads");
      ws.send("download/stop_stream", {});
    });
  });

  const allTotalCount = () => statusCounts().ALL ?? allTasks().length;

  return (
    <div class="text-slate-100 h-full flex overflow-hidden relative">
      {/* Main Content Column */}
      <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Toast Notification Banner */}
        <Show when={toastSignal.value}>
          {(toast) => (
            <div class="fixed top-4 right-4 z-50 animate-bounce">
              <div
                class={`px-4 py-2.5 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2 ${toast().type === "error"
                    ? "bg-rose-950/90 text-rose-200 border-rose-800"
                    : toast().type === "info"
                      ? "bg-sky-950/90 text-sky-200 border-sky-800"
                      : "bg-emerald-950/90 text-emerald-200 border-emerald-800"
                  }`}
              >
                <span>
                  {toast().type === "error"
                    ? Icons.alertTriangle("w-4 h-4")
                    : toast().type === "info"
                      ? Icons.info("w-4 h-4")
                      : Icons.checkCircle("w-4 h-4")}
                </span>
                <span>{toast().message}</span>
              </div>
            </div>
          )}
        </Show>

        {/* 1. Top Header */}
        <TopHeader />

        {/* 2. Smart Category & Status Filter Bar */}
        <TaskFilters />

        {/* 3. Scrollable Queue & Tasks Content with Infinite Scroll Pagination */}
        <div
          ref={containerRef}
          onScroll={handleScroll}
          class="flex-1 overflow-y-auto px-4 sm:px-6 py-4 scrollbar-thin"
        >
          <div class="flex items-center justify-between mb-3">
            <div class="flex items-center gap-2">
              <span class="text-xs font-bold text-slate-300 uppercase tracking-wider">
                {activeStatus() === "DOWNLOADING"
                  ? `Downloading (${activeDownloadingCount()})`
                  : activeStatus() === "ALL"
                    ? `All Downloads (${allTotalCount()})`
                    : `${activeStatus()} (${statusCounts()[activeStatus()] ?? filteredTasks().length})`}
              </span>
              <Show when={filteredTasks().length > 0}>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  Showing {displayedTasks().length} of {filteredTasks().length}
                  {allTotalCount() > filteredTasks().length ? ` (${allTotalCount()} total)` : ""}
                </span>
              </Show>
            </div>
            <span class="text-[10px] text-slate-500 hidden sm:inline">
              Tip: Click any task to inspect details or right-click for options
            </span>
          </div>

          {/* Loading Skeleton vs Empty State vs List */}
          <Show
            when={initialLoadedSignal.value || filteredTasks().length > 0}
            fallback={<ListSkeleton rows={5} />}
          >
          <Show
            when={filteredTasks().length > 0}
            fallback={
              <div class="p-12 text-center rounded-2xl bg-[#0D1424]/40 border border-slate-800/80 my-4 space-y-3">
                <div class="flex justify-center text-slate-500">{Icons.cloudDownload("w-10 h-10")}</div>
                <div class="text-sm font-semibold text-slate-300">No download tasks found</div>
                <p class="text-xs text-slate-500 max-w-sm mx-auto">
                  Queue is empty or filtered out. Add an HTTP/HTTPS, adult video, or BitTorrent magnet
                  download to begin.
                </p>
                <button
                  onClick={() => {
                    showAddModalSignal.value = true;
                  }}
                  class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/10 transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  {Icons.plus("w-3.5 h-3.5")}
                  <span>New Download</span>
                </button>
              </div>
            }
          >
            <div class="space-y-2.5">
              <For each={displayedTasks()}>
                {(task) => (
                  <ErrorBoundary name="TaskCard" resetKey={task.id} variant="inline">
                    <TaskCard task={task} />
                  </ErrorBoundary>
                )}
              </For>
            </div>

            {/* Scroll Pagination Footer / Loader */}
            <Show
              when={hasMore()}
              fallback={
                <Show when={filteredTasks().length > PAGE_SIZE}>
                  <div class="py-3 text-center text-[11px] text-slate-500 font-mono inline-flex items-center justify-center gap-1.5 w-full">
                    {Icons.check("w-3 h-3 text-emerald-400")}
                    <span>All {filteredTasks().length} downloads loaded</span>
                  </div>
                </Show>
              }
            >
              <div class="py-4 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredTasks().length))
                  }
                  class="px-4 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-xs text-indigo-400 font-semibold shadow-sm transition-all inline-flex items-center gap-2"
                >
                  <svg class="animate-spin h-3.5 w-3.5 text-indigo-400" fill="none" viewBox="0 0 24 24">
                    <circle
                      class="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      stroke-width="4"
                    />
                    <path
                      class="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  <span>
                    Showing {displayedTasks().length} of {filteredTasks().length} — Scroll down or
                    click to load more
                  </span>
                </button>
              </div>
            </Show>
          </Show>
          </Show>
        </div>
      </div>

      {/* Right-Hand Task Inspector Drawer */}
      <ErrorBoundary name="TaskInspector" variant="inline">
        <TaskInspector />
      </ErrorBoundary>

      {/* Right-Click Context Menu */}
      <Show when={contextMenuSignal.value}>
        <ErrorBoundary name="DownloadContextMenu" variant="silent">
          <ContextMenu />
        </ErrorBoundary>
      </Show>

      {/* Modals */}
      <Show when={showAddModalSignal.value}>
        <ErrorBoundary
          name="AddDownloadModal"
          variant="inline"
          onReset={() => {
            showAddModalSignal.value = false;
          }}
        >
          <AddDownloadModal />
        </ErrorBoundary>
      </Show>
      <Show when={showLimitsModalSignal.value}>
        <ErrorBoundary
          name="LimitsModal"
          variant="inline"
          onReset={() => {
            showLimitsModalSignal.value = false;
          }}
        >
          <LimitsModal />
        </ErrorBoundary>
      </Show>
      <Show when={refreshUrlTaskSignal.value}>
        <ErrorBoundary
          name="RefreshUrlModal"
          variant="inline"
          onReset={() => {
            refreshUrlTaskSignal.value = null;
          }}
        >
          <RefreshUrlModal />
        </ErrorBoundary>
      </Show>
      <Show when={deleteTargetSignal.value}>
        <ErrorBoundary
          name="DeleteConfirmModal"
          variant="inline"
          onReset={() => {
            deleteTargetSignal.value = null;
          }}
        >
          <DeleteConfirmModal />
        </ErrorBoundary>
      </Show>
    </div>
  );
}
