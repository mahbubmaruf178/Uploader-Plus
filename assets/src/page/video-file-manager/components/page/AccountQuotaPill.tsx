import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  cloudQuotasLoadingSignal,
  cloudQuotasSignal,
  fetchCloudQuotas,
  formatQuotaBytes,
  type CloudAccountEntry,
  type CloudAccountQuota,
} from "../../signals";

function getAccountQuota(account: CloudAccountEntry): CloudAccountQuota | null {
  const qv = cloudQuotasSignal.value[`${account.hostname}-${account.title}`];
  return qv && qv.supported && qv.total_bytes > 0 ? qv : null;
}

function quotaBarClass(usedPercent: number): string {
  if (usedPercent > 90) return "bg-rose-500";
  if (usedPercent > 75) return "bg-amber-500";
  return "bg-emerald-500";
}

function QuotaRefreshButton(): JSX.Element {
  return (
    <button
      type="button"
      disabled={cloudQuotasLoadingSignal.value}
      onClick={() => void fetchCloudQuotas(true)}
      class="text-slate-500 hover:text-indigo-400 disabled:opacity-50 cursor-pointer"
      title="Refresh drive storage quota"
    >
      <span
        class={
          cloudQuotasLoadingSignal.value ? "animate-spin inline-flex text-indigo-400" : "inline-flex"
        }
      >
        {Icons.refresh("w-3 h-3")}
      </span>
    </button>
  );
}

export function AccountQuotaPill(props: { account: CloudAccountEntry }): JSX.Element {
  return (
    <Show when={getAccountQuota(props.account)}>
      {(q) => (
        <div
          class="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono"
          title={`Used: ${formatQuotaBytes(q().used_bytes)} · Free: ${formatQuotaBytes(q().free_bytes)} · Total: ${formatQuotaBytes(q().total_bytes)} (${q().used_percent.toFixed(1)}% used)`}
        >
          <span class="text-emerald-400 font-bold">{formatQuotaBytes(q().free_bytes)} free</span>
          <span class="text-slate-600">/</span>
          <span class="text-slate-300">{formatQuotaBytes(q().total_bytes)}</span>
          <div class="w-12 h-1.5 rounded-full bg-slate-950 overflow-hidden">
            <div
              class={`h-1.5 rounded-full ${quotaBarClass(q().used_percent)}`}
              style={{ width: `${Math.min(100, Math.max(1, q().used_percent))}%` }}
            />
          </div>
          <QuotaRefreshButton />
        </div>
      )}
    </Show>
  );
}
