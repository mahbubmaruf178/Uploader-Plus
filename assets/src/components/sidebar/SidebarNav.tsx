import { For, createSelector, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { NAV_GROUPS } from "../NavIcons";

interface SidebarNavProps {
  currentUrl: string;
  onNavigate: () => void;
}

export function SidebarNav(props: SidebarNavProps): JSX.Element {
  const isActive = createSelector(() => props.currentUrl);

  return (
    <nav class="flex-1 px-3 py-4 space-y-5 overflow-y-auto scrollbar-thin">
      <For each={NAV_GROUPS}>
        {(group) => (
          <div class="space-y-1.5">
            <h3 class="px-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
              {group.title}
            </h3>
            <div class="space-y-1">
              <For each={group.links}>
                {(link) => (
                  <A
                    href={link.href}
                    onClick={() => props.onNavigate()}
                    class={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                      isActive(link.href)
                        ? "bg-indigo-500/15 text-indigo-300 shadow-sm border border-indigo-500/25"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
                    }`}
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <span class="text-sm shrink-0">{link.icon()}</span>
                      <span class="truncate">{link.label}</span>
                    </div>
                  </A>
                )}
              </For>
            </div>
          </div>
        )}
      </For>
    </nav>
  );
}
