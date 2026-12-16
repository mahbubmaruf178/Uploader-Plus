import { For, Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import { actions, fileStore, type LocalFileEntry } from "../../signals";
import type { MenuPosition } from "./positioning";
import { uploadItemToHost } from "./menuActions";
import { ProviderSubmenuItem } from "./ProviderSubmenuItem";

interface UploadSubmenuProps {
  item: LocalFileEntry;
  subPos: MenuPosition;
  expandedHost: string | null;
  totalAccounts: number;
  submenuRef: (el: HTMLDivElement) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onToggleHost: (id: string) => void;
}

export function UploadSubmenu(props: UploadSubmenuProps): JSX.Element {
  return (
    <div
      ref={props.submenuRef}
      onMouseEnter={() => props.onMouseEnter()}
      onMouseLeave={() => props.onMouseLeave()}
      class="context-menu fixed z-[60] bg-[#0D1424]/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl overflow-y-auto max-h-[75dvh] scrollbar-thin w-64 max-w-[90vw] p-1.5 animate-fadeIn ring-1 ring-white/5 select-none"
      style={`top:${props.subPos.top}px;left:${props.subPos.left}px;`}
      role="menu"
    >
      <div class="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-800/80 mb-1">
        <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          Upload to Host
        </span>
        <span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          {fileStore.configuredProviders.value.length} active
        </span>
      </div>

      <Show
        when={fileStore.configuredProviders.value.length > 0}
        fallback={
          <div class="px-2.5 py-2.5 rounded-xl bg-slate-900/60 border border-dashed border-slate-800 text-center space-y-1.5 my-1">
            <p class="text-[11px] text-slate-400">No host accounts configured yet</p>
            <A
              href="/host"
              onClick={() => actions.closeMenu()}
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold transition-colors cursor-pointer"
            >
              {Icons.settings("w-3.5 h-3.5")}
              <span>Configure Hosts</span>
            </A>
          </div>
        }
      >
        <div class="space-y-0.5">
          <For each={fileStore.configuredProviders.value}>
            {(provider) => (
              <ProviderSubmenuItem
                item={props.item}
                provider={provider}
                expanded={props.expandedHost === provider.id}
                onToggleExpand={() => props.onToggleHost(provider.id)}
              />
            )}
          </For>

          <Show when={fileStore.configuredProviders.value.length > 1}>
            <button
              type="button"
              class="w-full text-left px-2.5 py-2 mt-1 rounded-xl text-xs text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 transition-colors flex items-center justify-between gap-2 font-bold cursor-pointer"
              onClick={() => uploadItemToHost(props.item, "all")}
            >
              <span class="flex items-center gap-2">
                <span class="inline-flex">{Icons.cloudUpload("w-3.5 h-3.5")}</span>
                <span>Upload to All Configured</span>
              </span>
              <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-500/30">
                {props.totalAccounts} acc
              </span>
            </button>
          </Show>
        </div>
      </Show>
    </div>
  );
}
