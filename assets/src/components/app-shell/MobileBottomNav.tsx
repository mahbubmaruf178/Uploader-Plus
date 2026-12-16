import { For, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { ALL_NAV_LINKS } from "./useAppShellLifecycle";

export function MobileBottomNav(props: { currentUrl: string }): JSX.Element {
  return (
    <nav class="sm:hidden flex items-center justify-around bg-[#0B0F19]/95 backdrop-blur-md border-t border-slate-800 px-1 py-1.5 shrink-0 z-30 overflow-x-auto no-scrollbar">
      <For each={ALL_NAV_LINKS}>
        {(link) => (
          <A
            href={link.href}
            class={`flex flex-col items-center justify-center px-2 py-1 rounded-xl min-w-[48px] transition-all ${
              props.currentUrl === link.href
                ? "text-indigo-400 bg-indigo-500/10 font-bold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <span class="w-4 h-4 shrink-0 flex items-center justify-center">{link.icon()}</span>
            <span class="text-[9px] mt-0.5 truncate max-w-[54px]">{link.shortLabel}</span>
          </A>
        )}
      </For>
    </nav>
  );
}
