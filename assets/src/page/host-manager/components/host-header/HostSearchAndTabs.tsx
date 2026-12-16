import { For, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { categoryFilterSignal, searchQuerySignal } from "../../signals";
import type { CategoryTab } from "./categoryTabs";

function CategoryTabButton(props: { tab: CategoryTab }): JSX.Element {
  const active = () => categoryFilterSignal.value === props.tab.id;
  return (
    <button
      type="button"
      onClick={() => { categoryFilterSignal.value = props.tab.id; }}
      class={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
        active()
          ? "bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/20"
          : "bg-[#0D1424] text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
      }`}
    >
      <span>{props.tab.label}</span>
      <span class={`text-[10px] px-1.5 py-0.5 rounded-md ${active() ? "bg-white/20 text-white" : "bg-slate-800 text-slate-400"}`}>
        {props.tab.count}
      </span>
    </button>
  );
}

export function HostSearchAndTabs(props: { tabs: CategoryTab[] }): JSX.Element {
  return (
    <div class="space-y-3">
      <div class="relative">
        <input
          type="text"
          placeholder="Search hosts or accounts (e.g. Google Drive, Wasabi, MinIO, Proton, Qiniu, IDrive)..."
          value={searchQuerySignal.value}
          onInput={(e) => { searchQuerySignal.value = e.currentTarget.value; }}
          class="w-full py-2.5 pl-10 pr-4 rounded-xl bg-[#0D1424] border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all shadow-sm"
        />
        <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-xs pointer-events-none">
          {Icons.search("w-3.5 h-3.5")}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <For each={props.tabs}>{(tab) => <CategoryTabButton tab={tab} />}</For>
      </div>
    </div>
  );
}
