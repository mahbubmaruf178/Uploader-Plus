import { For, type JSX } from "solid-js";
import { CATEGORIES } from "../../helpers";
import { fileStore } from "../../signals";

type CategoryItem = (typeof CATEGORIES)[number];

function CategoryTabButton(props: { cat: CategoryItem }): JSX.Element {
  const isActive = () => fileStore.categoryFilter.value === props.cat.id;
  const count = () => fileStore.categoryCounts.value[props.cat.id] || 0;
  return (
    <button
      onClick={() => { fileStore.categoryFilter.value = props.cat.id; }}
      class={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer ${
        isActive()
          ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
          : "bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700/60"
      }`}
    >
      <span class="inline-flex">
        {typeof props.cat.icon === "function" ? props.cat.icon("w-3.5 h-3.5") : props.cat.icon}
      </span>
      <span>{props.cat.label}</span>
      <span
        class={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
          isActive() ? "bg-white/20 text-white" : "bg-slate-900 text-slate-400"
        }`}
      >
        {count()}
      </span>
    </button>
  );
}

export function CategoryFilterTabs(): JSX.Element {
  return (
    <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
      <For each={CATEGORIES}>{(cat) => <CategoryTabButton cat={cat} />}</For>
    </div>
  );
}
