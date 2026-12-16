import { Show, type JSX } from "solid-js";
import { fileStore } from "../../signals";

function SearchLensIcon(): JSX.Element {
  return (
    <svg
      class="absolute left-2.5 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-500"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  );
}

function ClearSearchButton(): JSX.Element {
  return (
    <button
      type="button"
      title="Clear search"
      onClick={() => { fileStore.query.value = ""; }}
      class="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
    >
      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
      </svg>
    </button>
  );
}

export function SearchInputBar(): JSX.Element {
  return (
    <div class="w-full md:w-64 relative">
      <input
        type="text"
        placeholder="Search in folder..."
        class="w-full py-1.5 pl-9 pr-8 rounded-lg bg-slate-800 border border-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-sm placeholder-slate-500 transition-all text-white"
        value={fileStore.query.value}
        onInput={(e) => { fileStore.query.value = e.currentTarget.value; }}
      />
      <SearchLensIcon />
      <Show when={fileStore.query.value}>
        <ClearSearchButton />
      </Show>
    </div>
  );
}
