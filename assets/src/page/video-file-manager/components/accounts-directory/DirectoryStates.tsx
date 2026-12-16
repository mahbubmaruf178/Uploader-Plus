import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { categoryFilterSignal, searchQuerySignal } from "../../signals";

export function LoadingDrivesBox(): JSX.Element {
  return (
    <div class="p-12 text-center text-slate-400 text-sm bg-[#0D1424] border border-slate-800/80 rounded-2xl">
      <svg class="animate-spin h-6 w-6 text-indigo-500 mx-auto mb-2" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
      </svg>
      <span>Loading connected cloud drives...</span>
    </div>
  );
}

export function EmptyAccountsBox(): JSX.Element {
  const hasFilter = () => Boolean(searchQuerySignal.value) || categoryFilterSignal.value !== "all";
  return (
    <div class="p-12 text-center text-slate-400 bg-[#0D1424] border border-slate-800/80 rounded-2xl">
      <div class="flex justify-center mb-2 text-slate-600">{Icons.folderOpen("w-10 h-10")}</div>
      <h3 class="text-sm font-bold text-slate-100 mb-1">No matching accounts</h3>
      <p class="text-xs text-slate-500">
        {hasFilter()
          ? "Try clearing your search filter or switching category tabs."
          : "No accounts configured yet. Add your first cloud or video host in Host Manager."}
      </p>
    </div>
  );
}
