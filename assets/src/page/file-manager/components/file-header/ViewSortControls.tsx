import { Show, type JSX } from "solid-js";
import { fileStore } from "../../signals";

function SortDirectionButton(): JSX.Element {
  return (
    <button
      class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer text-white"
      onClick={() => {
        fileStore.sortDir.value = fileStore.sortDir.value === "asc" ? "desc" : "asc";
      }}
    >
      <Show
        when={fileStore.sortDir.value === "asc"}
        fallback={
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4" />
          </svg>
        }
      >
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
        </svg>
      </Show>
    </button>
  );
}

function ViewModeButton(props: { mode: "grid" | "list"; path: string }): JSX.Element {
  const active = () => fileStore.view.value === props.mode;
  return (
    <button
      class={`p-1.5 rounded-md transition-all cursor-pointer ${
        active() ? "bg-slate-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
      }`}
      onClick={() => { fileStore.view.value = props.mode; }}
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d={props.path} />
      </svg>
    </button>
  );
}

export function ViewSortControls(): JSX.Element {
  return (
    <div class="flex items-center gap-3">
      <div class="flex items-center gap-2">
        <select
          class="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 outline-none cursor-pointer text-white"
          value={fileStore.sortKey.value}
          onChange={(e) => {
            fileStore.sortKey.value = e.currentTarget.value as "name" | "date" | "size";
          }}
        >
          <option value="name" selected={fileStore.sortKey.value === "name"}>Name</option>
          <option value="date" selected={fileStore.sortKey.value === "date"}>Date</option>
          <option value="size" selected={fileStore.sortKey.value === "size"}>Size</option>
        </select>
        <SortDirectionButton />
      </div>
      <div class="h-6 w-px bg-slate-700" />
      <div class="flex bg-slate-800 rounded-lg p-0.5 border border-slate-700">
        <ViewModeButton mode="grid" path="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        <ViewModeButton mode="list" path="M4 6h16M4 10h16M4 14h16M4 18h16" />
      </div>
    </div>
  );
}
