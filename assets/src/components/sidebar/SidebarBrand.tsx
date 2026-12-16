import { Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import AppLogo from "../AppLogo";
import { NavIcons } from "../NavIcons";
import { Icons } from "../Icons";
import { unreadCountSignal } from "@/page/notifications/signals";

interface SidebarBrandProps {
  appVersion: string;
  onCloseMobile: () => void;
}

export function SidebarBrand(props: SidebarBrandProps): JSX.Element {
  return (
    <div class="p-3.5 sm:p-4.5 flex items-center justify-between gap-3">
      <A
        href="/"
        onClick={() => props.onCloseMobile()}
        class="flex items-center gap-3 min-w-0 cursor-pointer select-none decoration-transparent"
        title="Uploader Plus Dashboard"
      >
        <AppLogo size="w-10 h-10" />
        <div class="min-w-0 flex flex-col justify-center">
          <div class="flex items-center gap-2 leading-none">
            <span class="text-lg sm:text-xl font-bold tracking-tight text-white">Uploader</span>
            <span class="text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white tracking-wide">
              PLUS
            </span>
          </div>
          <div class="flex items-center gap-2 mt-1.5">
            <span class="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            <span class="text-[9.5px] font-semibold font-mono tracking-wider uppercase text-slate-400 truncate">
              v{props.appVersion.split("-")[0]} •{" "}
              {props.appVersion.includes("-")
                ? props.appVersion.split("-").slice(1).join("-")
                : "Stable"}
            </span>
          </div>
        </div>
      </A>

      <div class="flex items-center gap-1.5 shrink-0">
        <A
          href="/notifications"
          onClick={() => props.onCloseMobile()}
          class="relative p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
          title="Notifications & System Logs"
          aria-label="View notifications"
        >
          <span class="flex items-center justify-center">{NavIcons.bell()}</span>
          <Show when={unreadCountSignal.value > 0}>
            <span class="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center px-1 rounded-full text-[9px] font-bold bg-rose-500 text-white">
              {unreadCountSignal.value > 99 ? "99+" : unreadCountSignal.value}
            </span>
          </Show>
        </A>

        <button
          type="button"
          onClick={() => props.onCloseMobile()}
          class="lg:hidden p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer flex items-center justify-center"
          aria-label="Close navigation menu"
        >
          {Icons.close("w-4 h-4")}
        </button>
      </div>
    </div>
  );
}
