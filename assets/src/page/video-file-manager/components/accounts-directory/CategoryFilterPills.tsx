import { For, Show, createMemo, type JSX } from "solid-js";
import { accountsComputed, categoryFilterSignal } from "../../signals";

const CATEGORY_TABS: Array<{ id: string; label: string }> = [
  { id: "all", label: "All Hosts" },
  { id: "cloud", label: "Cloud Drives" },
  { id: "object", label: "Object & S3" },
  { id: "video", label: "Video Hosts" },
  { id: "protocol", label: "FTP / Protocol" },
];

function CategoryPill(props: { id: string; label: string; count: number }): JSX.Element {
  const active = () => categoryFilterSignal.value === props.id;
  return (
    <button
      type="button"
      onClick={() => { categoryFilterSignal.value = props.id; }}
      class={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
        active()
          ? "bg-indigo-600 text-white border-indigo-500 shadow-lg shadow-indigo-500/20"
          : "bg-[#0D1424] text-slate-400 hover:text-slate-200 border-slate-800/90 hover:border-slate-700"
      }`}
    >
      <span>{props.label}</span>
      <span class={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${active() ? "bg-white/20 text-white" : "bg-slate-900 text-slate-400"}`}>
        {props.count}
      </span>
    </button>
  );
}

export function CategoryFilterPills(): JSX.Element {
  const categoryCounts = createMemo(() => {
    const counts: Record<string, number> = { all: accountsComputed.value.length };
    for (const acc of accountsComputed.value) counts[acc.category] = (counts[acc.category] || 0) + 1;
    return counts;
  });
  const visibleTabs = createMemo(() =>
    CATEGORY_TABS.filter((t) => t.id === "all" || (categoryCounts()[t.id] || 0) > 0)
  );
  return (
    <Show when={accountsComputed.value.length > 0}>
      <div class="flex flex-wrap items-center gap-2 mb-5">
        <For each={visibleTabs()}>
          {(tab) => <CategoryPill id={tab.id} label={tab.label} count={categoryCounts()[tab.id] || 0} />}
        </For>
      </div>
    </Show>
  );
}
