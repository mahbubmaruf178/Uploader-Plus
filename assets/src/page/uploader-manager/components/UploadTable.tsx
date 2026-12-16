import { For, Show, createSelector, type JSX } from "solid-js";
import type { UploadTask } from "@/types/app";
import { selectedTaskIdSignal } from "../signals";
import { UploadTableFooter } from "./upload-table/UploadTableFooter";
import { EmptyUploadsState, UploadTableHeader } from "./upload-table/UploadTableHeader";
import { UploadTableRow } from "./upload-table/UploadTableRow";
import { useUploadPagination } from "./upload-table/useUploadPagination";

function UploadTableGrid(props: { uploads: UploadTask[]; isSelected: (id: string) => boolean }): JSX.Element {
  return (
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
          <For each={props.uploads}>{(task) => <UploadTableRow task={task} selected={props.isSelected(task.id)} />}</For>
        </tbody>
      </table>
    </div>
  );
}

export default function UploadTable(): JSX.Element {
  const pg = useUploadPagination();
  const isSelected = createSelector(() => selectedTaskIdSignal.value || "");
  return (
    <div class="bg-[#0D1424]/60 border border-slate-800/80 rounded-2xl shadow-xl overflow-hidden">
      <UploadTableHeader total={pg.totalFiltered()} />
      <Show when={pg.totalFiltered() > 0} fallback={<EmptyUploadsState />}>
        <UploadTableGrid uploads={pg.displayedUploads()} isSelected={isSelected} />
        <div ref={(el) => pg.setSentinelEl(el)} class="h-1 w-full pointer-events-none" />
        <UploadTableFooter shown={pg.displayedUploads().length} total={pg.totalFiltered()} hasMore={pg.hasMore()} onLoadMore={pg.loadMore} />
      </Show>
    </div>
  );
}
