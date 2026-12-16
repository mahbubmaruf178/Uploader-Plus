import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ListSkeleton } from "@/components/Skeleton";
import type { DownloadTask } from "@/types/app";
import {
  filteredTasksComputed,
  initialLoadedSignal,
  showAddModalSignal,
  statusCountsComputed,
  statusFilterSignal,
  tasksSignal,
} from "../signals";
import { PAGE_SIZE, useTaskPagination } from "../useTaskPagination";
import { TaskCard } from "./TaskCard";

function QueueSummaryHeader(props: { filteredCount: number; shownCount: number }): JSX.Element {
  const status = () => statusFilterSignal.value;
  const counts = () => statusCountsComputed.value || {};
  const totalAll = () => counts().ALL ?? (tasksSignal.value || []).length;
  const heading = () =>
    status() === "DOWNLOADING"
      ? `Downloading (${counts().DOWNLOADING || 0})`
      : status() === "ALL"
        ? `All Downloads (${totalAll()})`
        : `${status()} (${counts()[status()] ?? props.filteredCount})`;
  return (
    <div class="flex items-center justify-between mb-3">
      <div class="flex items-center gap-2">
        <span class="text-xs font-bold text-slate-300 uppercase tracking-wider">{heading()}</span>
        <Show when={props.filteredCount > 0}>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            Showing {props.shownCount} of {props.filteredCount}
            {totalAll() > props.filteredCount ? ` (${totalAll()} total)` : ""}
          </span>
        </Show>
      </div>
      <span class="text-[10px] text-slate-500 hidden sm:inline">
        Tip: Click any task to inspect details or right-click for options
      </span>
    </div>
  );
}

function EmptyTasksState(): JSX.Element {
  return (
    <div class="p-12 text-center rounded-2xl bg-[#0D1424]/40 border border-slate-800/80 my-4 space-y-3">
      <div class="flex justify-center text-slate-500">{Icons.cloudDownload("w-10 h-10")}</div>
      <div class="text-sm font-semibold text-slate-300">No download tasks found</div>
      <p class="text-xs text-slate-500 max-w-sm mx-auto">
        Queue is empty or filtered out. Add an HTTP/HTTPS, adult video, or BitTorrent magnet download
        to begin.
      </p>
      <button
        onClick={() => { showAddModalSignal.value = true; }}
        class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/10 transition-all inline-flex items-center gap-2 cursor-pointer"
      >
        {Icons.plus("w-3.5 h-3.5")}
        <span>New Download</span>
      </button>
    </div>
  );
}

function LoadMoreIcon(): JSX.Element {
  return (
    <svg class="h-3.5 w-3.5 text-indigo-400" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
}

function PaginationFooter(props: {
  hasMore: boolean;
  shownCount: number;
  totalCount: number;
  onLoadMore: () => void;
}): JSX.Element {
  const doneBanner = (
    <Show when={props.totalCount > PAGE_SIZE}>
      <div class="py-3 text-center text-[11px] text-slate-500 font-mono inline-flex items-center justify-center gap-1.5 w-full">
        {Icons.check("w-3 h-3 text-emerald-400")}
        <span>All {props.totalCount} downloads loaded</span>
      </div>
    </Show>
  );
  return (
    <Show when={props.hasMore} fallback={doneBanner}>
      <div class="py-4 text-center">
        <button
          type="button"
          onClick={() => props.onLoadMore()}
          class="px-4 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-xs text-indigo-400 font-semibold shadow-sm transition-all inline-flex items-center gap-2"
        >
          <LoadMoreIcon />
          <span>Showing {props.shownCount} of {props.totalCount} — Scroll down or click to load more</span>
        </button>
      </div>
    </Show>
  );
}

function TaskCardsList(props: { tasks: DownloadTask[] }): JSX.Element {
  return (
    <div class="space-y-2.5">
      <For each={props.tasks}>
        {(task) => (
          <ErrorBoundary name="TaskCard" resetKey={task.id} variant="inline">
            <TaskCard task={task} />
          </ErrorBoundary>
        )}
      </For>
    </div>
  );
}

export function TaskQueuePanel(): JSX.Element {
  const filteredTasks = () => filteredTasksComputed.value || [];
  const p = useTaskPagination(filteredTasks);
  return (
    <div ref={p.setContainerRef} onScroll={p.handleScroll} class="flex-1 overflow-y-auto px-4 sm:px-6 py-4 scrollbar-thin">
      <QueueSummaryHeader filteredCount={filteredTasks().length} shownCount={p.displayedTasks().length} />
      <Show when={initialLoadedSignal.value || filteredTasks().length > 0} fallback={<ListSkeleton rows={5} />}>
        <Show when={filteredTasks().length > 0} fallback={<EmptyTasksState />}>
          <TaskCardsList tasks={p.displayedTasks()} />
          <PaginationFooter
            hasMore={p.hasMore()}
            shownCount={p.displayedTasks().length}
            totalCount={filteredTasks().length}
            onLoadMore={p.loadMore}
          />
        </Show>
      </Show>
    </div>
  );
}
