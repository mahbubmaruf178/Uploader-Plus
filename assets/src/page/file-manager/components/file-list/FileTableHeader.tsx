import { Show, type JSX } from "solid-js";
import { actions, fileStore } from "../../signals";

type SortCol = "name" | "date" | "size";

function SortIndicator(props: { col: SortCol }): JSX.Element {
  return (
    <Show when={fileStore.sortKey.value === props.col}>
      <span class="ml-1 text-indigo-400">{fileStore.sortDir.value === "asc" ? "↑" : "↓"}</span>
    </Show>
  );
}

function SortableHeaderCell(props: { col: SortCol; label: string; class?: string; right?: boolean }): JSX.Element {
  return (
    <th
      class={`py-3 px-4 cursor-pointer hover:text-white transition-colors ${props.class || ""}`}
      onClick={() => actions.toggleSort(props.col)}
    >
      <div class={`flex items-center gap-1 ${props.right ? "justify-end" : ""}`}>
        <span>{props.label}</span>
        <SortIndicator col={props.col} />
      </div>
    </th>
  );
}

export function FileTableHeader(): JSX.Element {
  return (
    <thead>
      <tr class="border-b border-slate-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider bg-slate-950/40 select-none">
        <th class="py-3 px-4 w-12 text-center">
          <input
            type="checkbox"
            checked={fileStore.isAllSelected.value}
            onChange={actions.toggleSelectAll}
            class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-4 h-4"
          />
        </th>
        <SortableHeaderCell col="name" label="Name" />
        <SortableHeaderCell col="date" label="Date Modified" class="w-44" />
        <th class="py-3 px-4 w-28">Format</th>
        <SortableHeaderCell col="size" label="Size" class="w-32 text-right" right />
        <th class="py-3 px-4 w-24 text-center">Actions</th>
      </tr>
    </thead>
  );
}
