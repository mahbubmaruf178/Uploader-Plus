import { Show, type JSX } from "solid-js";
import { selectedTaskIdSignal, selectedTaskComputed } from "../signals";
import { useInspectorData } from "./inspector/useInspectorData";
import { InspectorHeader, InspectorTaskSummary } from "./inspector/InspectorHeader";
import { OverviewTab } from "./inspector/OverviewTab";
import { TorrentTabsPanel } from "./inspector/TorrentTabsPanel";

export function TaskInspector(): JSX.Element {
  const data = useInspectorData();
  const closeInspector = () => {
    selectedTaskIdSignal.value = null;
  };

  return (
    <Show when={selectedTaskComputed.value}>
      {(task) => (
        <>
          <div
            class="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
            onClick={closeInspector}
          />
          <aside class="fixed inset-y-0 right-0 z-50 w-full sm:w-[400px] lg:static lg:z-auto lg:w-[380px] xl:w-[420px] bg-[#0B0F19] border-l border-slate-800 flex flex-col h-full shrink-0 select-none animate-slideLeft shadow-2xl lg:shadow-none">
            <InspectorHeader
              task={task()}
              activeTab={data.inspectorTab()}
              onSelectTab={data.setInspectorTab}
              getTabLabel={data.getTabLabel}
              onClose={closeInspector}
            />

            <div class="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 scrollbar-thin">
              <InspectorTaskSummary task={task()} />

              <Show when={data.inspectorTab() === "general"}>
                <OverviewTab
                  task={task()}
                  segments={data.segments()}
                  btDetails={data.btDetails()}
                  onCopy={data.copyText}
                  onApplyTorrentAction={data.applyTorrentAction}
                />
              </Show>

              <Show when={task().engine === "TORRENT" && data.inspectorTab() !== "general"}>
                <TorrentTabsPanel
                  taskId={task().id}
                  activeTab={data.inspectorTab() as "files" | "peers" | "trackers"}
                  btDetails={data.btDetails()}
                  onRefreshDetails={data.fetchBtDetailsNow}
                  onApplyTorrentAction={data.applyTorrentAction}
                />
              </Show>
            </div>
          </aside>
        </>
      )}
    </Show>
  );
}
