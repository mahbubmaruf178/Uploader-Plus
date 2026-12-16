import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { UploadTask } from "@/types/app";
import { formatBytes, formatSpeed, canRetryUpload, formatUploadRoute } from "../helpers";
import HostBadge from "./HostBadge";
import {
  filteredUploadsComputed,
  selectedTaskIdSignal,
  statusFilterSignal,
  searchQuerySignal,
  sortBySignal,
  contextMenuSignal,
  linkHealthMapSignal,
  handleCancelUpload,
  handleRetryUpload,
  handleDeleteUpload,
} from "../signals";

export default function UploadTable(): JSX.Element {
  const PAGE_SIZE = 15;
  const [visibleCount, setVisibleCount] = createSignal(PAGE_SIZE);
  const [sentinelEl, setSentinelEl] = createSignal<HTMLDivElement | null>(null);

  const filteredUploads = () => filteredUploadsComputed.value;

  // Reset pagination window when filters or search change
  const filterKey = createMemo(
    () => `${statusFilterSignal.value}-${searchQuerySignal.value}-${sortBySignal.value}`
  );
  createEffect(
    on(filterKey, () => {
      setVisibleCount(PAGE_SIZE);
    })
  );

  const displayedUploads = createMemo(() => filteredUploads().slice(0, visibleCount()));
  const hasMore = () => visibleCount() < filteredUploads().length;

  // Infinite scroll trigger via IntersectionObserver
  createEffect(() => {
    const el = sentinelEl();
    const more = hasMore();
    const total = filteredUploads().length;
    if (!el || !more) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, total));
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(el);
    onCleanup(() => observer.disconnect());
  });

  const onRowContextMenu = (e: MouseEvent, task: UploadTask) => {
    e.preventDefault();
    e.stopPropagation();
    contextMenuSignal.value = {
      x: Math.min(e.clientX, window.innerWidth - 220),
      y: Math.min(e.clientY, window.innerHeight - 220),
      task,
    };
  };

  const onRowClick = (task: UploadTask) => {
    selectedTaskIdSignal.value = selectedTaskIdSignal.value === task.id ? null : task.id;
  };

  const tableTitle = () => {
    switch (statusFilterSignal.value) {
      case "UPLOADING":
        return "Uploading";
      case "QUEUED":
        return "Queued";
      case "PAUSED":
        return "Paused / Canceled";
      case "COMPLETED":
        return "Completed";
      case "FAILED":
        return "Failed";
      default:
        return "All Uploads";
    }
  };

  return (
    <div class="bg-[#0D1424]/60 border border-slate-800/80 rounded-2xl shadow-xl overflow-hidden">
      <div class="p-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 class="text-sm font-bold text-white flex items-center gap-2">
            <span class="inline-flex">{Icons.cloudUpload("w-4 h-4 text-indigo-400")}</span>
            <span>
              {tableTitle()} ({filteredUploads().length})
            </span>
          </h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Unified queue and history of all automatic and manual host uploads.
          </p>
        </div>
      </div>

      <Show
        when={filteredUploads().length > 0}
        fallback={
          <div class="p-12 text-center text-slate-500">
            <div class="flex justify-center text-slate-600 mb-2">
              {Icons.cloudUpload("w-10 h-10")}
            </div>
            <h3 class="text-sm font-bold text-slate-300">No Uploads Found</h3>
            <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Uploads triggered automatically by AutoMotion or started manually will appear here.
            </p>
          </div>
        }
      >
        <div class="overflow-x-auto scrollbar-thin">
          <table class="w-full text-left text-xs border-collapse">
            <thead>
              <tr class="bg-slate-950/40 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800/80">
                <th class="py-3.5 px-4">Task Name & Route</th>
                <th class="py-3.5 px-4">Target Host</th>
                <th class="py-3.5 px-4">File Size</th>
                <th class="py-3.5 px-4">Status & Progress</th>
                <th class="py-3.5 px-4 text-right">Actions / Link</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/40 font-medium">
              <For each={displayedUploads()}>
                {(task) => {
                  const isQueued = () => task.status === "QUEUED";
                  const isUploading = () => task.status === "UPLOADING";
                  const isCompleted = () => task.status === "COMPLETED";
                  const isFailed = () => task.status === "FAILED";
                  const isCancelled = () => task.status === "CANCELLED";
                  const isSelected = () => selectedTaskIdSignal.value === task.id;
                  const isCopy = () =>
                    task.source === "COPY" ||
                    String(task.id || "").includes("copy") ||
                    String(task.filePath || "").startsWith("[");
                  const route = createMemo(() => formatUploadRoute(task));

                  return (
                    <tr
                      onClick={() => onRowClick(task)}
                      onContextMenu={(e) => onRowContextMenu(e, task)}
                      class={`cursor-pointer hover:bg-slate-800/20 transition-colors ${
                        isSelected() ? "bg-indigo-500/10" : ""
                      }`}
                    >
                      <td class="py-3.5 px-4">
                        <div class="flex items-center gap-2.5">
                          <span class="inline-flex shrink-0">
                            {isCopy()
                              ? Icons.refresh("w-4 h-4 text-indigo-400")
                              : Icons.film("w-4 h-4 text-purple-400")}
                          </span>
                          <div class="min-w-0">
                            <div
                              class="font-bold text-slate-200 truncate max-w-xs sm:max-w-md"
                              title={route().taskName}
                            >
                              {route().taskName}
                            </div>
                            <div
                              class="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium max-w-xs sm:max-w-lg"
                              title={route().tooltip}
                            >
                              <span class="text-slate-400 truncate max-w-[160px] sm:max-w-[210px]">
                                {route().sourceDisplay}
                              </span>
                              <span class="text-indigo-400 font-bold shrink-0">→</span>
                              <span class="text-sky-300/90 truncate max-w-[160px] sm:max-w-[210px]">
                                {route().destDisplay}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td class="py-3.5 px-4 whitespace-nowrap">
                        <HostBadge
                          hostname={task.hostname}
                          accountTitle={task.accountTitle}
                          folderLabel={route().destFolder}
                        />
                      </td>

                      <td class="py-3.5 px-4 whitespace-nowrap text-slate-300 font-mono">
                        {(task.size || task.total || 0) > 0
                          ? formatBytes(task.size || task.total)
                          : "—"}
                      </td>

                      <td class="py-3.5 px-4 min-w-[220px]">
                        <div class="space-y-1">
                          <div class="flex items-center justify-between text-[11px]">
                            <span
                              class={`font-bold ${
                                isCompleted()
                                  ? "text-emerald-400"
                                  : isUploading()
                                    ? "text-blue-400"
                                    : isQueued()
                                      ? "text-indigo-400"
                                      : isFailed()
                                        ? "text-rose-400"
                                        : "text-amber-400"
                              }`}
                            >
                              {isCancelled() ? "USER CANCELED" : task.status}
                            </span>
                            <Show when={isUploading()}>
                              <span class="font-mono text-slate-400 text-[10px]">
                                {typeof task.percent === "number" ? task.percent.toFixed(1) : 0}% ·{" "}
                                {formatSpeed(task.speed)}
                              </span>
                            </Show>
                            <Show when={isQueued()}>
                              <span class="font-mono text-indigo-400/80 text-[10px]">
                                In Queue (Waiting for slot)
                              </span>
                            </Show>
                          </div>

                          <Show when={isUploading()}>
                            <div class="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden border border-slate-800/60">
                              <div
                                class="bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 h-1.5 rounded-full transition-all duration-300"
                                style={{ width: `${task.percent || 0}%` }}
                              />
                            </div>
                          </Show>

                          <Show when={isQueued()}>
                            <div class="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden border border-slate-800/60">
                              <div class="bg-indigo-500/40 h-1.5 rounded-full w-full animate-pulse" />
                            </div>
                          </Show>

                          <Show when={isCancelled()}>
                            <div class="text-[10px] text-amber-400/80 truncate max-w-xs">
                              Canceled by user
                            </div>
                          </Show>

                          <Show when={isFailed() && task.error}>
                            <div
                              class="text-[10px] text-rose-400 truncate max-w-xs flex items-center gap-1"
                              title={task.error}
                            >
                              {Icons.alertTriangle("w-3 h-3 shrink-0")}
                              <span>{task.error}</span>
                            </div>
                          </Show>
                        </div>
                      </td>

                      <td
                        class="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div class="inline-flex items-center justify-end gap-1.5">
                          <Show when={linkHealthMapSignal.value[task.id]}>
                            {(lh) => (
                              <span
                                title={lh().reason || `HTTP ${lh().http_status || ""}`}
                                class={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                                  lh().status === "alive"
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                                    : lh().status === "dead"
                                      ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                                      : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                                }`}
                              >
                                {lh().status}
                              </span>
                            )}
                          </Show>
                          <Show when={linkHealthMapSignal.value[task.id]?.status === "dead"}>
                            <button
                              type="button"
                              onClick={() => handleRetryUpload(task)}
                              class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition-colors cursor-pointer"
                              title="Link appears dead — click to re-upload"
                            >
                              {Icons.refresh("w-3 h-3")}
                              <span>Re-Upload</span>
                            </button>
                          </Show>
                          <Show when={task.resultUrl}>
                            <a
                              href={task.resultUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 transition-colors"
                            >
                              <span>Open URL</span>
                              {Icons.externalLink("w-3 h-3")}
                            </a>
                          </Show>
                          <Show when={isUploading() || isQueued()}>
                            <button
                              onClick={() => handleCancelUpload(task)}
                              class="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/20 text-[11px] font-bold transition-colors cursor-pointer"
                              title="Pause / Cancel Upload"
                            >
                              {Icons.pause("w-3.5 h-3.5")}
                            </button>
                          </Show>
                          <Show when={canRetryUpload(task)}>
                            <button
                              onClick={() => handleRetryUpload(task)}
                              class="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 border border-indigo-500/20 text-[11px] font-bold transition-colors cursor-pointer"
                              title="Retry Upload"
                            >
                              {Icons.refresh("w-3.5 h-3.5")}
                            </button>
                          </Show>
                          <button
                            onClick={() => void handleDeleteUpload(task)}
                            class="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 text-[11px] transition-colors cursor-pointer"
                            title="Delete Task"
                          >
                            {Icons.trash("w-3.5 h-3.5")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }}
              </For>
            </tbody>
          </table>
        </div>

        {/* Intersection Observer Sentinel */}
        <div ref={(el) => setSentinelEl(el)} class="h-1 w-full pointer-events-none" />

        {/* Scroll Pagination Footer / Loader */}
        <div class="p-3.5 border-t border-slate-800/80 bg-slate-950/20 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <div class="flex items-center gap-2">
            <span>
              Showing <strong class="text-white">{displayedUploads().length}</strong> of{" "}
              <strong class="text-white">{filteredUploads().length}</strong> uploads
            </span>
            <Show when={hasMore()}>
              <span class="text-[11px] text-indigo-400 font-mono">
                • Scroll down or click to load more
              </span>
            </Show>
          </div>

          <Show
            when={hasMore()}
            fallback={
              <Show when={filteredUploads().length > PAGE_SIZE}>
                <span class="text-[11px] text-slate-500 font-mono inline-flex items-center gap-1">
                  {Icons.check("w-3 h-3 text-emerald-400")}
                  <span>All {filteredUploads().length} uploads loaded</span>
                </span>
              </Show>
            }
          >
            <button
              type="button"
              onClick={() =>
                setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredUploads().length))
              }
              class="px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-semibold border border-indigo-500/30 transition-all flex items-center gap-1.5"
            >
              <svg class="animate-spin h-3 w-3 text-indigo-400" fill="none" viewBox="0 0 24 24">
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
                Load More ({filteredUploads().length - displayedUploads().length} remaining)
              </span>
            </button>
          </Show>
        </div>
      </Show>
    </div>
  );
}
