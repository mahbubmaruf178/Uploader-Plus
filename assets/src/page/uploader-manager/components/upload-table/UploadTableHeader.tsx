import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { statusFilterSignal } from "../../signals";
import { getUploadTableTitle } from "./useUploadPagination";

export function UploadTableHeader(props: { total: number }): JSX.Element {
  return (
    <div class="p-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-sm font-bold text-white flex items-center gap-2">
          <span class="inline-flex">{Icons.cloudUpload("w-4 h-4 text-indigo-400")}</span>
          <span>{getUploadTableTitle(statusFilterSignal.value)} ({props.total})</span>
        </h2>
        <p class="text-xs text-slate-400 mt-0.5">
          Unified queue and history of all automatic and manual host uploads.
        </p>
      </div>
    </div>
  );
}

export function EmptyUploadsState(): JSX.Element {
  return (
    <div class="p-12 text-center text-slate-500">
      <div class="flex justify-center text-slate-600 mb-2">{Icons.cloudUpload("w-10 h-10")}</div>
      <h3 class="text-sm font-bold text-slate-300">No Uploads Found</h3>
      <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
        Uploads triggered automatically by AutoMotion or started manually will appear here.
      </p>
    </div>
  );
}
