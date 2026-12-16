import { For, Show, type JSX } from "solid-js";
import type { ConfiguredHostProvider } from "../../helpers";
import { fileStore } from "../../signals";

function SingleAccountItem(props: {
  provider: ConfiguredHostProvider;
  onSelect: (id: string, title: string) => void;
}): JSX.Element {
  const firstTitle = () => props.provider.accounts[0]?.title || "";
  return (
    <button
      onClick={() => props.onSelect(props.provider.id, firstTitle())}
      class="w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-800 text-slate-200 hover:text-white flex items-center justify-between gap-2 cursor-pointer transition-colors"
    >
      <span class="flex items-center gap-2 min-w-0">
        <span class="inline-flex shrink-0">{props.provider.icon("w-3.5 h-3.5")}</span>
        <span class="truncate">{props.provider.label}</span>
      </span>
      <Show when={firstTitle()}>
        <span class="text-[10px] font-mono text-slate-400 truncate max-w-[80px]">
          {firstTitle()}
        </span>
      </Show>
    </button>
  );
}

function MultiAccountGroup(props: {
  provider: ConfiguredHostProvider;
  onSelect: (id: string, title: string) => void;
}): JSX.Element {
  return (
    <div class="border-t border-slate-800/70 first:border-t-0 mt-1 pt-1">
      <div class="px-3 py-1 text-[10px] font-bold text-slate-400 flex items-center gap-1.5">
        <span class="inline-flex">{props.provider.icon("w-3 h-3")}</span>
        <span>{props.provider.label}</span>
      </div>
      <For each={props.provider.accounts}>
        {(acc, i) => (
          <button
            onClick={() => props.onSelect(props.provider.id, acc.title || "")}
            class="w-full pl-6 pr-3 py-1.5 text-left text-xs font-medium hover:bg-slate-800 text-slate-200 hover:text-white flex items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <span class="truncate">{acc.title || `${props.provider.label} #${i() + 1}`}</span>
            <span class="text-[10px] text-indigo-400 shrink-0">Upload →</span>
          </button>
        )}
      </For>
    </div>
  );
}

export function HostUploadMenu(props: {
  onSelect: (id: string, title: string) => void;
}): JSX.Element {
  return (
    <div class="absolute bottom-full mb-2 left-0 w-60 max-h-72 overflow-y-auto bg-[#0D1424] border border-slate-700 rounded-xl shadow-2xl py-1.5 z-50 animate-fadeIn">
      <div class="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
        Target Cloud Account
      </div>
      <For each={fileStore.configuredProviders.value}>
        {(p) => (
          <Show
            when={p.accounts.length > 1}
            fallback={<SingleAccountItem provider={p} onSelect={props.onSelect} />}
          >
            <MultiAccountGroup provider={p} onSelect={props.onSelect} />
          </Show>
        )}
      </For>
      <Show when={fileStore.configuredProviders.value.length === 0}>
        <div class="px-3 py-2 text-[11px] text-slate-400 italic">No hosts configured</div>
      </Show>
    </div>
  );
}
