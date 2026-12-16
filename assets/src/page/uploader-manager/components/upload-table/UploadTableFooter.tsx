import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { UPLOAD_PAGE_SIZE } from "./useUploadPagination";

function LoadMoreIcon(): JSX.Element {
  return (
    <svg class="h-3 w-3 text-indigo-400" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
}

function LoadMoreButton(props: { remaining: number; onClick: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={props.onClick}
      class="px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-semibold border border-indigo-500/30 transition-all flex items-center gap-1.5"
    >
      <LoadMoreIcon />
      <span>Load More ({props.remaining} remaining)</span>
    </button>
  );
}

export function UploadTableFooter(props: { shown: number; total: number; hasMore: boolean; onLoadMore: () => void }): JSX.Element {
  return (
    <div class="p-3.5 border-t border-slate-800/80 bg-slate-950/20 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
      <div class="flex items-center gap-2">
        <span>Showing <strong class="text-white">{props.shown}</strong> of <strong class="text-white">{props.total}</strong> uploads</span>
        <Show when={props.hasMore}><span class="text-[11px] text-indigo-400 font-mono">• Scroll down or click to load more</span></Show>
      </div>
      <Show
        when={props.hasMore}
        fallback={
          <Show when={props.total > UPLOAD_PAGE_SIZE}>
            <span class="text-[11px] text-slate-500 font-mono inline-flex items-center gap-1">
              {Icons.check("w-3 h-3 text-emerald-400")}<span>All {props.total} uploads loaded</span>
            </span>
          </Show>
        }
      >
        <LoadMoreButton remaining={props.total - props.shown} onClick={props.onLoadMore} />
      </Show>
    </div>
  );
}
