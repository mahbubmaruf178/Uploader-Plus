import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { ConfiguredProvider, DashboardAccountQuota, DashboardStats } from "../types";
import { HostAccountItem } from "./HostAccountItem";

interface HostAccountsCardProps {
  hosts: DashboardStats["hosts"];
  configuredProviders: ConfiguredProvider[];
  quotasMap: Record<string, DashboardAccountQuota>;
  onOpenCloudFiles: () => void;
  onOpenHostManager: () => void;
}

export function HostAccountsCard(props: HostAccountsCardProps): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <span class="text-purple-400 flex items-center">{Icons.server("w-4 h-4")}</span>
            <span>Host Manager Accounts ({props.hosts.total_accounts || 0} Total)</span>
          </h3>
          <p class="text-[11px] text-slate-400">
            <Show
              when={props.configuredProviders.length > 0}
              fallback={<>0 of {props.hosts.providers_count || 0} supported providers configured</>}
            >
              {props.configuredProviders
                .slice(0, 5)
                .map((p) => `${p.label}: ${p.count}`)
                .join(" · ")}
              {props.configuredProviders.length > 5
                ? ` · +${props.configuredProviders.length - 5} more`
                : ""}
              {props.hosts.providers_count
                ? ` (${props.configuredProviders.length}/${props.hosts.providers_count} providers)`
                : ""}
            </Show>
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            onClick={() => props.onOpenCloudFiles()}
            class="px-3 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/20 text-xs font-bold cursor-pointer"
          >
            Cloud Videos
          </button>
          <button
            type="button"
            onClick={() => props.onOpenHostManager()}
            class="px-3 py-1.5 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/20 text-xs font-bold cursor-pointer"
          >
            Host Manager
          </button>
        </div>
      </div>

      <Show
        when={(props.hosts.accounts || []).length > 0}
        fallback={
          <div class="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            No host accounts configured yet.
          </div>
        }
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
          <For each={props.hosts.accounts || []}>
            {(acc) => (
              <HostAccountItem
                account={acc}
                quota={props.quotasMap[`${acc.host}-${acc.title}`]}
              />
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
