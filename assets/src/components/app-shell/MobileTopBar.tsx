import { For, Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import AppLogo from "@/components/AppLogo";
import { Icons } from "@/components/Icons";
import { NavIcons } from "@/components/NavIcons";
import { themeSignal, toggleTheme } from "@/lib/theme";
import { unreadCountSignal } from "@/page/notifications/signals";
import { ALL_NAV_LINKS, getActiveNav } from "./useAppShellLifecycle";

function MobileMenuButton(props: { onOpen: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => props.onOpen()}
      class="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors cursor-pointer shrink-0"
      aria-label="Open navigation menu"
    >
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    </button>
  );
}

function MobileBrandTitle(props: { currentUrl: string; onOpenMenu: () => void }): JSX.Element {
  const activeNav = () => getActiveNav(props.currentUrl);
  return (
    <div class="flex items-center gap-2.5 min-w-0">
      <MobileMenuButton onOpen={props.onOpenMenu} />
      <AppLogo size="w-7 h-7" />
      <div class="min-w-0">
        <div class="text-xs font-bold text-white truncate flex items-center gap-1.5">
          <span class="w-4 h-4 shrink-0 flex items-center justify-center">{activeNav()?.icon()}</span>
          <span class="truncate">{activeNav()?.label || "Uploader Plus"}</span>
        </div>
      </div>
    </div>
  );
}

function TabletNavLinks(props: { currentUrl: string }): JSX.Element {
  return (
    <div class="hidden sm:flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[55vw]">
      <For each={ALL_NAV_LINKS}>
        {(link) => (
          <A
            href={link.href}
            class={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
              props.currentUrl === link.href
                ? "bg-indigo-600 text-white"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
            }`}
          >
            <span class="w-3.5 h-3.5 shrink-0 flex items-center justify-center">{link.icon()}</span>
            <span>{link.shortLabel}</span>
          </A>
        )}
      </For>
    </div>
  );
}

function MobileHeaderActions(): JSX.Element {
  const isDark = () => themeSignal.value === "dark";
  return (
    <div class="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={() => toggleTheme()}
        class="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-amber-400 transition-colors cursor-pointer shrink-0 flex items-center justify-center"
        title={isDark() ? "Switch to White (Light) Mode" : "Switch to Dark Mode"}
        aria-label="Toggle Dark/Light theme"
      >
        {isDark() ? Icons.sun("w-4 h-4") : Icons.moon("w-4 h-4 text-indigo-400")}
      </button>
      <A
        href="/notifications"
        class="relative p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors shrink-0"
        title="Notifications & System Logs"
      >
        {NavIcons.bell()}
        <Show when={unreadCountSignal.value > 0}>
          <span class="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-rose-500 text-white shadow-sm shadow-rose-500/40">
            {unreadCountSignal.value > 99 ? "99+" : unreadCountSignal.value}
          </span>
        </Show>
      </A>
    </div>
  );
}

export function MobileTopBar(props: { currentUrl: string; onOpenMenu: () => void }): JSX.Element {
  return (
    <header class="lg:hidden flex items-center justify-between px-3.5 py-2.5 bg-[#0B0F19] border-b border-slate-800 shrink-0 z-30">
      <MobileBrandTitle currentUrl={props.currentUrl} onOpenMenu={props.onOpenMenu} />
      <TabletNavLinks currentUrl={props.currentUrl} />
      <MobileHeaderActions />
    </header>
  );
}
