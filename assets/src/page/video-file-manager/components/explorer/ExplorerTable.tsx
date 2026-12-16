import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatCreatedAt, type RemoteItem } from "../../helpers";
import { IconFile, IconFolder, IconSort } from "../../icons";
import SkeletonRow from "../SkeletonRow";
import { formatFileSizeOrDuration } from "./listUtils";
import type { SortField } from "./types";
import type { ExplorerController } from "./useExplorerState";

function ExplorerTableHeader(props: { allSelected: boolean; onToggleAll: () => void; onSort: (f: SortField) => void }): JSX.Element {
  return (
    <thead>
      <tr>
        <th class="fm-th fm-th-check">
          <input type="checkbox" class="fm-checkbox" checked={props.allSelected} onChange={props.onToggleAll} title="Select all items on this page" />
        </th>
        <th class="fm-th fm-th-name"><button type="button" class="fm-sort-btn" onClick={() => props.onSort("name")}>Name <IconSort /></button></th>
        <th class="fm-th fm-th-filter" aria-label="Actions" />
        <th class="fm-th"><button type="button" class="fm-sort-btn" onClick={() => props.onSort("views")}>Views <IconSort /></button></th>
        <th class="fm-th"><button type="button" class="fm-sort-btn" onClick={() => props.onSort("uploaded")}>Created At <IconSort /></button></th>
        <th class="fm-th"><button type="button" class="fm-sort-btn" onClick={() => props.onSort("size")}>Size <IconSort /></button></th>
      </tr>
    </thead>
  );
}

function EmptyFolderRow(props: { hasSearch: boolean }): JSX.Element {
  return (
    <tr>
      <td colSpan={6} class="fm-empty-cell">
        <div class="fm-empty">
          <div class="fm-empty-icon flex justify-center text-slate-600 mb-2">{Icons.folderOpen("w-8 h-8")}</div>
          <p class="fm-empty-title">{props.hasSearch ? "No items match your search" : "This folder is empty"}</p>
          <p class="fm-empty-sub">{props.hasSearch ? "Try a different search term or clear the filter" : "No files or folders found here"}</p>
        </div>
      </td>
    </tr>
  );
}

function FolderRow(props: { item: RemoteItem; keyStr: string; ctrl: ExplorerController }): JSX.Element {
  const active = () => props.ctrl.sel.isItemSelected(props.keyStr) || props.ctrl.sel.isItemMenuOpen(props.keyStr);
  return (
    <tr class={`fm-row ${active() ? "fm-row-selected" : ""}`} onContextMenu={(e) => props.ctrl.openContextMenuAt(e, props.item)}>
      <td class="fm-td fm-td-check">
        <input type="checkbox" class="fm-checkbox" checked={props.ctrl.sel.isItemSelected(props.keyStr)} onChange={() => props.ctrl.sel.toggleSelect(props.keyStr)} />
      </td>
      <td class="fm-td fm-td-name">
        <button class="fm-folder-btn" onClick={() => props.ctrl.nav.navigateInto(props.item)}>
          <span class="fm-folder-icon"><IconFolder /></span><span>{props.item.name}</span>
        </button>
      </td>
      <td class="fm-td fm-td-action" style="position: relative">
        <button class="fm-action-dots" title="Right-click or click for actions" onClick={(e) => props.ctrl.openContextMenuFromBtn(e, props.item)}>···</button>
      </td>
      <td class="fm-td fm-dash">—</td><td class="fm-td fm-dash">—</td><td class="fm-td fm-dash">—</td>
    </tr>
  );
}

function FileRow(props: { item: RemoteItem; keyStr: string; ctrl: ExplorerController }): JSX.Element {
  const active = () => props.ctrl.sel.isItemSelected(props.keyStr) || props.ctrl.sel.isItemMenuOpen(props.keyStr);
  return (
    <tr class={`fm-row ${active() ? "fm-row-selected" : ""}`} onContextMenu={(e) => props.ctrl.openContextMenuAt(e, props.item)}>
      <td class="fm-td fm-td-check">
        <input type="checkbox" class="fm-checkbox" checked={props.ctrl.sel.isItemSelected(props.keyStr)} onChange={() => props.ctrl.sel.toggleSelect(props.keyStr)} />
      </td>
      <td class="fm-td fm-td-name">
        <span class="fm-file-icon"><IconFile /></span>
        <span class="fm-file-name" style="cursor:pointer;" onClick={() => props.ctrl.sig.previewTarget[1](props.item)}>{props.item.title || props.item.name || props.item.file_code}</span>
      </td>
      <td class="fm-td fm-td-action" style="position: relative">
        <button class="fm-action-dots" title="Right-click or click for actions" onClick={(e) => props.ctrl.openContextMenuFromBtn(e, props.item)}>···</button>
      </td>
      <td class="fm-td fm-meta">{parseInt(String(props.item.views || 0), 10).toLocaleString()}</td>
      <td class="fm-td fm-meta">{formatCreatedAt(props.item.uploaded ?? props.item.created_at)}</td>
      <td class="fm-td fm-meta">{formatFileSizeOrDuration(props.item)}</td>
    </tr>
  );
}

export default function ExplorerTable(props: { ctrl: ExplorerController }): JSX.Element {
  const { sig, views, sel, nav } = props.ctrl;
  return (
    <table class="fm-table">
      <ExplorerTableHeader allSelected={sel.allPageSelected()} onToggleAll={sel.toggleAll} onSort={nav.handleSortClick} />
      <tbody>
        <Show when={!sig.loading[0]()} fallback={<For each={[1, 2, 3, 4, 5, 6, 7]}>{() => <SkeletonRow />}</For>}>
          <Show when={views.allItems().length > 0 || sig.error[0]()} fallback={<EmptyFolderRow hasSearch={Boolean(sig.search[0]().trim())} />}>
            <For each={views.pageItems()}>
              {(item) => {
                const keyStr = item._key || "";
                return (
                  <Show when={item._type === "folder"} fallback={<FileRow item={item} keyStr={keyStr} ctrl={props.ctrl} />}>
                    <FolderRow item={item} keyStr={keyStr} ctrl={props.ctrl} />
                  </Show>
                );
              }}
            </For>
          </Show>
        </Show>
      </tbody>
    </table>
  );
}
