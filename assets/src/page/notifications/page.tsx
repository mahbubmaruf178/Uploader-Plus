import { onCleanup, onMount, type JSX } from "solid-js";
import {
  initLogWebSocket,
  markAllRead,
  fetchLogs,
} from "./signals";

import { NotificationHeader } from "./components/NotificationHeader";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { NotificationFilters } from "./components/NotificationFilters";
import { NotificationList } from "./components/NotificationList";
import { NotificationDetailModal } from "./components/NotificationDetailModal";
import { Pagination } from "./components/Pagination";

export function NotificationPage(): JSX.Element {
  onMount(() => {
    markAllRead();
    void fetchLogs();
    const cleanup = initLogWebSocket();
    onCleanup(() => {
      markAllRead();
      if (cleanup) cleanup();
    });
  });

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 max-w-6xl mx-auto space-y-5 sm:space-y-6">
      <NotificationHeader />
      <NotificationFilters />
      <ErrorBoundary name="NotificationList" variant="inline">
        <NotificationList />
      </ErrorBoundary>
      <Pagination />
      <ErrorBoundary name="NotificationDetailModal" variant="inline">
        <NotificationDetailModal />
      </ErrorBoundary>
    </div>
  );
}

export default NotificationPage;
