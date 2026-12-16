import type { JSX } from "solid-js";
import { useDownloadStream } from "./useDownloadStream";
import { TopHeader } from "./components/TopHeader";
import { TaskFilters } from "./components/TaskFilters";
import { ToastBanner } from "./components/ToastBanner";
import { TaskQueuePanel } from "./components/TaskQueuePanel";
import { DownloadOverlays } from "./components/DownloadOverlays";

export default function DownloadManagerPage(): JSX.Element {
  useDownloadStream();

  return (
    <div class="text-slate-100 h-full flex overflow-hidden relative">
      <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <ToastBanner />
        <TopHeader />
        <TaskFilters />
        <TaskQueuePanel />
      </div>
      <DownloadOverlays />
    </div>
  );
}
