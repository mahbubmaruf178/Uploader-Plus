import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

function MetricCard(props: { label: string; value: string; icon: JSX.Element; iconClass: string }): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-lg flex items-center justify-between">
      <div>
        <span class="text-xs font-semibold text-slate-400">{props.label}</span>
        <h3 class="text-xl font-bold text-white mt-1">{props.value}</h3>
      </div>
      <div class={`h-10 w-10 rounded-xl flex items-center justify-center font-bold ${props.iconClass}`}>
        {props.icon}
      </div>
    </div>
  );
}

export function HostMetricsGrid(props: { serviceCount: number; accountCount: number }): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <MetricCard
        label="Total Services"
        value={`${props.serviceCount} Providers`}
        icon={Icons.globe("w-5 h-5")}
        iconClass="bg-indigo-500/10 text-indigo-400"
      />
      <MetricCard
        label="Configured Accounts"
        value={`${props.accountCount} Accounts`}
        icon={Icons.key("w-5 h-5")}
        iconClass="bg-emerald-500/10 text-emerald-400"
      />
    </div>
  );
}
