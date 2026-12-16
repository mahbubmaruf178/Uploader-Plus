import { Show, type JSX } from "solid-js";
import { formatBytes, hostBadgeMeta } from "../helpers";
import type { DashboardAccountQuota, DashboardHostAccount } from "../types";

interface HostAccountItemProps {
  account: DashboardHostAccount;
  quota?: DashboardAccountQuota;
}

export function HostAccountItem(props: HostAccountItemProps): JSX.Element {
  const badge = () => hostBadgeMeta(props.account.host);
  const validQuota = () => {
    const q = props.quota;
    return q && q.supported && q.total_bytes > 0 ? q : null;
  };

  return (
    <div class="p-3 rounded-xl bg-slate-900/70 border border-slate-800/90 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-xs font-bold text-white truncate">{props.account.title}</div>
          <div class="text-[10px] text-slate-400 uppercase font-mono mt-0.5">
            {props.account.host}
          </div>
        </div>
        <span class={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${badge().cls}`}>
          {badge().short}
        </span>
      </div>
      <Show when={validQuota()}>
        {(quota) => (
          <div class="space-y-1">
            <div class="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>
                {formatBytes(quota().used_bytes)} / {formatBytes(quota().total_bytes)}
              </span>
              <span>{quota().used_percent.toFixed(0)}%</span>
            </div>
            <div class="w-full h-1 rounded-full bg-slate-950 overflow-hidden">
              <div
                class={`h-1 rounded-full ${
                  quota().used_percent > 90
                    ? "bg-rose-500"
                    : quota().used_percent > 75
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                }`}
                style={{ width: `${Math.min(100, Math.max(1, quota().used_percent))}%` }}
              />
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
