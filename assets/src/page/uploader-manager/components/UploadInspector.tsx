import { Show, type JSX } from "solid-js";
import type { UploadTask } from "@/types/app";
import { selectedTaskComputed, selectedTaskIdSignal } from "../signals";
import { isCopyTask } from "./upload-inspector/inspectorHelpers";
import {
  InspectorHeader,
  InspectorProgressBox,
  InspectorTaskSummary,
} from "./upload-inspector/InspectorTaskHeader";
import {
  InspectorActionButtons,
  InspectorResultLink,
  InspectorStatsGrid,
} from "./upload-inspector/InspectorMetricsAndActions";
import { InspectorRouteDetails } from "./upload-inspector/InspectorRouteDetails";

function UploadInspectorDrawer(props: { task: UploadTask; onClose: () => void }): JSX.Element {
  return (
    <>
      <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden" onClick={props.onClose} />
      <aside class="fixed inset-y-0 right-0 z-50 w-full sm:w-96 lg:static lg:z-auto lg:w-80 xl:w-96 bg-[#0B0F19] border-l border-slate-800 flex flex-col h-full shrink-0 select-none animate-slideLeft shadow-2xl lg:shadow-none">
        <InspectorHeader isCopy={isCopyTask(props.task)} onClose={props.onClose} />
        <div class="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin">
          <InspectorTaskSummary task={props.task} />
          <InspectorProgressBox task={props.task} />
          <InspectorStatsGrid task={props.task} />
          <InspectorActionButtons task={props.task} />
          <InspectorResultLink url={props.task.resultUrl} />
          <div class="h-px bg-slate-850" />
          <InspectorRouteDetails task={props.task} />
        </div>
      </aside>
    </>
  );
}

export default function UploadInspector(): JSX.Element {
  const close = () => {
    selectedTaskIdSignal.value = null;
  };
  return (
    <Show when={selectedTaskComputed.value}>
      {(task) => <UploadInspectorDrawer task={task()} onClose={close} />}
    </Show>
  );
}
