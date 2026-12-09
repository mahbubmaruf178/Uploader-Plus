import { For, Show, createMemo, type JSX } from "solid-js";
import {
  pageSignal,
  pageSizeSignal,
  totalLogsSignal,
  fetchLogs,
} from "../signals";

export function Pagination(): JSX.Element {
  const page = () => pageSignal.value;
  const pageSize = () => pageSizeSignal.value;
  const total = () => totalLogsSignal.value;

  const totalPages = () => Math.max(1, Math.ceil(total() / pageSize()));
  const startRecord = () => (page() - 1) * pageSize() + 1;
  const endRecord = () => Math.min(page() * pageSize(), total());

  const goToPage = (p: number) => {
    if (p < 1 || p > totalPages() || p === page()) return;
    pageSignal.value = p;
    void fetchLogs();
  };

  // Generate visible page numbers with ellipsis window
  const pageNumbers = createMemo(() => {
    const pages: number[] = [];
    const maxVisible = 5;
    const tp = totalPages();
    let start = Math.max(1, page() - 2);
    const end = Math.min(tp, start + maxVisible - 1);

    if (end - start < maxVisible - 1) {
      start = Math.max(1, end - maxVisible + 1);
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  });

  return (
    <Show when={total() > 0}>
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-800 text-xs text-slate-400">
        {/* Summary Text */}
        <div>
          Showing <span class="font-bold text-slate-200">{startRecord()}</span> to{" "}
          <span class="font-bold text-slate-200">{endRecord()}</span> of{" "}
          <span class="font-bold text-slate-200">{total()}</span> records
        </div>

        {/* Controls */}
        <div class="flex items-center gap-1.5 self-end sm:self-center">
          {/* Prev Button */}
          <button
            type="button"
            disabled={page() <= 1}
            onClick={() => goToPage(page() - 1)}
            class="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 font-semibold transition-all"
          >
            ← Prev
          </button>

          {/* Numbered Buttons */}
          <For each={pageNumbers()}>
            {(p) => (
              <button
                type="button"
                onClick={() => goToPage(p)}
                class={`w-8 h-8 rounded-xl font-bold transition-all text-xs ${
                  p === page()
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                    : "bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200"
                }`}
              >
                {p}
              </button>
            )}
          </For>

          {/* Next Button */}
          <button
            type="button"
            disabled={page() >= totalPages()}
            onClick={() => goToPage(page() + 1)}
            class="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 font-semibold transition-all"
          >
            Next →
          </button>
        </div>
      </div>
    </Show>
  );
}

export default Pagination;
