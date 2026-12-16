import { Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import {
  accountsComputed,
  cloudQuotasLoadingSignal,
  fetchCloudQuotas,
  searchQuerySignal,
} from "../../signals";

function DirectoryTitle(): JSX.Element {
  const count = () => accountsComputed.value.length;
  return (
    <div>
      <h1 class="fm-accounts-title">
        <span class="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
          {Icons.folder("w-5 h-5")}
        </span>
        <span>Cloud Files &amp; Drives</span>
        <span class="fm-config-pill">
          <span class="fm-config-dot" />
          {count()} {count() === 1 ? "Drive" : "Drives"}
        </span>
      </h1>
      <p class="fm-accounts-sub">
        Select any connected cloud drive or host account to browse, organize, and transfer files.
      </p>
    </div>
  );
}

function DirectorySearchBar(): JSX.Element {
  return (
    <div class="fm-accounts-search-bar flex-1 sm:flex-initial">
      <span class="inline-flex text-slate-500">{Icons.search("w-3.5 h-3.5")}</span>
      <input
        type="text"
        placeholder="Filter by account or provider..."
        value={searchQuerySignal.value}
        onInput={(e) => { searchQuerySignal.value = e.currentTarget.value; }}
        class="fm-accounts-search-input"
      />
      <Show when={searchQuerySignal.value}>
        <button
          type="button"
          onClick={() => { searchQuerySignal.value = ""; }}
          class="text-slate-400 hover:text-slate-200 inline-flex items-center cursor-pointer"
          title="Clear filter"
        >
          {Icons.close("w-3.5 h-3.5")}
        </button>
      </Show>
    </div>
  );
}

function DirectoryToolbar(): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
      <DirectorySearchBar />
      <button
        type="button"
        disabled={cloudQuotasLoadingSignal.value}
        onClick={() => void fetchCloudQuotas(true)}
        class="px-3.5 py-2.5 rounded-xl bg-[#0D1424] hover:bg-slate-800/80 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
        title="Refresh storage space across all connected drives"
      >
        <span class={cloudQuotasLoadingSignal.value ? "animate-spin inline-flex text-indigo-400" : "inline-flex text-slate-400"}>
          {Icons.refresh("w-3.5 h-3.5")}
        </span>
        <span>Refresh Storage</span>
      </button>
      <A
        href="/compare"
        class="px-3.5 py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-300 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
        title="Open Dual-Pane Visual Folder Comparison"
      >
        <span>⇄ Compare Folders</span>
      </A>
    </div>
  );
}

export function DirectoryHeader(): JSX.Element {
  return (
    <div class="fm-accounts-header">
      <DirectoryTitle />
      <DirectoryToolbar />
    </div>
  );
}
