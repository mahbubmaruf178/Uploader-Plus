import { createEffect, createMemo, createSignal, on } from "solid-js";
import type { DownloadTask } from "@/types/app";
import {
  categoryFilterSignal,
  engineFilterSignal,
  searchQuerySignal,
  sortBySignal,
  statusFilterSignal,
} from "./signals";

export const PAGE_SIZE = 15;

export function useTaskPagination(filteredTasks: () => DownloadTask[]) {
  const [visibleCount, setVisibleCount] = createSignal(PAGE_SIZE);
  let containerRef: HTMLDivElement | undefined;
  const filterKey = createMemo(
    () =>
      `${categoryFilterSignal.value}-${statusFilterSignal.value}-${engineFilterSignal.value}-${searchQuerySignal.value}-${sortBySignal.value}`
  );
  createEffect(on(filterKey, () => {
    setVisibleCount(PAGE_SIZE);
    if (containerRef) containerRef.scrollTop = 0;
  }));
  const loadMore = () => setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredTasks().length));
  const handleScroll = (e: Event & { currentTarget: HTMLDivElement }) => {
    const el = e.currentTarget;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 150 && visibleCount() < filteredTasks().length) {
      loadMore();
    }
  };
  return {
    setContainerRef: (el: HTMLDivElement) => { containerRef = el; },
    handleScroll,
    loadMore,
    displayedTasks: createMemo(() => filteredTasks().slice(0, visibleCount())),
    hasMore: () => visibleCount() < filteredTasks().length,
  };
}
