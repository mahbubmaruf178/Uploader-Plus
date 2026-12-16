import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { ConfiguredHostProvider } from "../../helpers";
import type { LocalFileEntry } from "../../signals";
import { MenuIcons } from "./MenuIcons";
import { uploadItemToHost } from "./menuActions";

interface ProviderSubmenuItemProps {
  item: LocalFileEntry;
  provider: ConfiguredHostProvider;
  expanded: boolean;
  onToggleExpand: () => void;
}

export function ProviderSubmenuItem(props: ProviderSubmenuItemProps): JSX.Element {
  const hasMultiple = () => props.provider.accounts.length > 1;
  const singleAccTitle = () => props.provider.accounts[0]?.title || "";

  return (
    <div class="rounded-xl overflow-hidden">
      <div class="flex items-center">
        <button
          type="button"
          class={`flex-1 text-left px-2.5 py-2 rounded-lg text-xs font-semibold ${props.provider.colorClass} transition-colors flex items-center justify-between gap-2 min-w-0 cursor-pointer`}
          onClick={() => uploadItemToHost(props.item, props.provider.id, singleAccTitle())}
        >
          <span class="flex items-center gap-2 min-w-0">
            <span class="inline-flex shrink-0">
              {typeof props.provider.icon === "function"
                ? props.provider.icon("w-3.5 h-3.5")
                : props.provider.icon}
            </span>
            <span class="truncate">{props.provider.label}</span>
          </span>
          <Show when={!hasMultiple() && singleAccTitle()}>
            <span
              class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900/80 text-slate-400 border border-slate-800 truncate max-w-[85px]"
              title={singleAccTitle()}
            >
              {singleAccTitle()}
            </span>
          </Show>
        </button>

        <Show when={hasMultiple()}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              props.onToggleExpand();
            }}
            title="Choose specific account"
            class="px-2 py-1.5 mr-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-[10px] font-mono font-bold text-indigo-300 border border-slate-800 flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
          >
            <span>{props.provider.accounts.length}</span>
            {MenuIcons.chevronDown(`w-2.5 h-2.5 transition-transform ${props.expanded ? "rotate-180" : ""}`)}
          </button>
        </Show>
      </div>

      <Show when={hasMultiple() && props.expanded}>
        <div class="ml-5 mr-1 my-1 pl-2 border-l-2 border-indigo-500/30 space-y-0.5">
          <For each={props.provider.accounts}>
            {(acc) => (
              <button
                type="button"
                onClick={() => uploadItemToHost(props.item, props.provider.id, acc.title)}
                class="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:bg-indigo-500/15 hover:text-white flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span class="truncate inline-flex items-center gap-1">
                  {Icons.key("w-3 h-3 text-amber-400")}
                  <span>{acc.title}</span>
                </span>
                <span class="text-[9px] text-indigo-400 font-bold shrink-0">Upload →</span>
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
