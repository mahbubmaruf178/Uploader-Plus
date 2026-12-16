import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { ConfiguredProvider, DashboardStats } from "../types";

interface HostManagerKpiCardProps {
  hosts: DashboardStats["hosts"];
  configuredProviders: ConfiguredProvider[];
  onNavigate: () => void;
}

export function HostManagerKpiCard(props: HostManagerKpiCardProps): JSX.Element {
  return (
    <div
      onClick={() => props.onNavigate()}
      class="bg-[#0D1424] hover:border-purple-500/40 border border-slate-800/80 rounded-2xl p-5 shadow-lg transition-all cursor-pointer group"
    >
      <div class="flex items-center justify-between mb-3">
        <span class="text-xs font-bold uppercase tracking-wider text-slate-400">Host Manager</span>
        <span class="h-9 w-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
          {Icons.server("w-5 h-5")}
        </span>
      </div>
      <div class="flex items-baseline justify-between">
        <div>
          <span class="text-3xl font-extrabold text-white font-mono">
            {props.hosts.total_accounts || 0}
          </span>
          <span class="text-xs text-slate-400 ml-1.5">accounts</span>
        </div>
        <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-500/10 text-purple-300 border border-purple-500/25">
          {props.hosts.providers_count || 0} Providers
        </span>
      </div>
      <div class="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-slate-400 font-mono">
        <Show
          when={props.configuredProviders.length > 0}
          fallback={<span class="text-slate-500 font-sans">No providers configured yet</span>}
        >
          <For each={props.configuredProviders.slice(0, 4)}>
            {(prov) => (
              <span title={`${prov.label}: ${prov.count}`} class="flex items-center gap-1">
                <span class="text-purple-300 flex items-center">{prov.icon("w-3.5 h-3.5")}</span>
                <strong class="text-slate-200">{prov.count}</strong>
              </span>
            )}
          </For>
          <Show when={props.configuredProviders.length > 4}>
            <span class="text-slate-500">+{props.configuredProviders.length - 4} more</span>
          </Show>
        </Show>
      </div>
    </div>
  );
}
