import { For, Show, type JSX } from "solid-js";
import type { ExplorerController } from "./useExplorerState";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200];

function PageSummary(props: { ctrl: ExplorerController }): JSX.Element {
  const { views } = props.ctrl;
  return (
    <div class="fm-page-summary">
      <Show when={views.totalItems() > 0} fallback={<span>0 matching items on loaded pages</span>}>
        Showing <strong>{views.startIdx() + 1}–{views.endIdx()}</strong> of{" "}
        <strong>{views.totalItems().toLocaleString()}</strong>
        <span class="fm-page-breakdown">
          ({views.filteredFolders().length} {views.filteredFolders().length === 1 ? "folder" : "folders"},{" "}
          {views.filteredFiles().length} {views.filteredFiles().length === 1 ? "file" : "files"})
        </span>
      </Show>
    </div>
  );
}

function PageNavButtons(props: { ctrl: ExplorerController }): JSX.Element {
  const { sig, views } = props.ctrl;
  const setPage = sig.page[1];
  return (
    <div class="fm-page-controls">
      <button type="button" class="fm-page-btn" disabled={views.safePage() <= 1} onClick={() => setPage(1)} title="First page">«</button>
      <button type="button" class="fm-page-btn" disabled={views.safePage() <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} title="Previous page">‹ Prev</button>
      <For each={views.pageNumbers()}>
        {(num) => (
          <Show when={typeof num === "number"} fallback={<span class="fm-page-ellipsis">{num}</span>}>
            <button type="button" class={`fm-page-btn ${num === views.safePage() ? "fm-page-btn-active" : ""}`} onClick={() => setPage(num as number)}>{num}</button>
          </Show>
        )}
      </For>
      <button type="button" class="fm-page-btn" disabled={views.safePage() >= views.totalPages()} onClick={() => setPage((p) => Math.min(views.totalPages(), p + 1))} title="Next page">Next ›</button>
      <button type="button" class="fm-page-btn" disabled={views.safePage() >= views.totalPages()} onClick={() => setPage(views.totalPages())} title="Last page">»</button>
    </div>
  );
}

function PageSizeSelector(props: { ctrl: ExplorerController }): JSX.Element {
  const { sig, nav } = props.ctrl;
  return (
    <div class="fm-page-size-wrap">
      <Show when={sig.hasMore[0]() && sig.nextToken[0]()}>
        <button type="button" class="fm-page-btn fm-page-btn-active" disabled={sig.loadingMore[0]()} onClick={nav.loadMore} title="Fetch next page from remote provider">
          {sig.loadingMore[0]() ? "Loading more..." : "Load More"}
        </button>
      </Show>
      <span class="fm-page-info">Per page:</span>
      <select class="fm-page-size-select" value={sig.pageSize[0]()} onChange={(e) => nav.handlePageSizeChange(Number(e.currentTarget.value) || 25)}>
        <For each={PAGE_SIZE_OPTIONS}>
          {(sz) => <option value={sz} selected={sig.pageSize[0]() === sz}>{sz}</option>}
        </For>
      </select>
    </div>
  );
}

export default function ExplorerPagination(props: { ctrl: ExplorerController }): JSX.Element {
  const { sig, views } = props.ctrl;
  return (
    <Show when={!sig.loading[0]() && (views.totalItems() > 0 || (sig.hasMore[0]() && sig.nextToken[0]()))}>
      <div class="fm-pagination">
        <PageSummary ctrl={props.ctrl} />
        <PageNavButtons ctrl={props.ctrl} />
        <PageSizeSelector ctrl={props.ctrl} />
      </div>
    </Show>
  );
}
