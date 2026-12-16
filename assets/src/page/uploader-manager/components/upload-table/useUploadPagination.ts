import { createEffect, createMemo, createSignal, on, onCleanup } from "solid-js";
import {
  filteredUploadsComputed,
  searchQuerySignal,
  sortBySignal,
  statusFilterSignal,
} from "../../signals";

export const UPLOAD_PAGE_SIZE = 15;

export function getUploadTableTitle(filter: string): string {
  switch (filter) {
    case "UPLOADING": return "Uploading";
    case "QUEUED": return "Queued";
    case "PAUSED": return "Paused / Canceled";
    case "COMPLETED": return "Completed";
    case "FAILED": return "Failed";
    default: return "All Uploads";
  }
}

export function useUploadPagination() {
  const [visibleCount, setVisibleCount] = createSignal(UPLOAD_PAGE_SIZE);
  const [sentinelEl, setSentinelEl] = createSignal<HTMLDivElement | null>(null);
  const filterKey = createMemo(() => `${statusFilterSignal.value}-${searchQuerySignal.value}-${sortBySignal.value}`);
  createEffect(on(filterKey, () => setVisibleCount(UPLOAD_PAGE_SIZE)));

  const displayedUploads = createMemo(() => filteredUploadsComputed.value.slice(0, visibleCount()));
  const totalFiltered = createMemo(() => filteredUploadsComputed.value.length);
  const hasMore = createMemo(() => visibleCount() < totalFiltered());
  const loadMore = () => setVisibleCount((prev) => Math.min(prev + UPLOAD_PAGE_SIZE, totalFiltered()));

  createEffect(() => {
    const el = sentinelEl();
    const total = totalFiltered();
    if (!el || !hasMore()) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) setVisibleCount((p) => Math.min(p + UPLOAD_PAGE_SIZE, total)); },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    onCleanup(() => observer.disconnect());
  });
  return { displayedUploads, totalFiltered, hasMore, loadMore, setSentinelEl };
}
