import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  cloudQuotasLoadingSignal,
  cloudQuotasSignal,
  fetchCloudQuotas,
  formatQuotaBytes,
} from "../../signals";

type QuotaInfo = NonNullable<(typeof cloudQuotasSignal.value)[string]>;

function QuotaErrorCard(props: { error: string }): JSX.Element {
  return (
    <div class="bg-slate-900/50 px-3 py-2.5 rounded-xl border border-slate-800/70 flex items-center justify-between text-[11px]" title={props.error}>
      <span class="text-slate-400">Quota unavailable</span>
      <button
        type="button"
        disabled={cloudQuotasLoadingSignal.value}
        onClick={(e) => { e.stopPropagation(); void fetchCloudQuotas(true); }}
        class="text-slate-400 hover:text-indigo-400 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
        title={props.error || "Retry drive storage quota"}
      >
        <span class={cloudQuotasLoadingSignal.value ? "animate-spin inline-flex" : "inline-flex"}>{Icons.refresh("w-3 h-3")}</span>
        <span class="text-[10px] font-semibold">Retry</span>
      </button>
    </div>
  );
}

function QuotaReadyCard(props: { shortLabel: string }): JSX.Element {
  return (
    <div class="bg-slate-900/50 px-3 py-2.5 rounded-xl border border-slate-800/70 flex items-center justify-between text-[11px]">
      <span class="inline-flex items-center gap-1.5 text-slate-300 font-medium">
        <span class="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        Connected · Ready
      </span>
      <span class="text-[10px] text-slate-500 font-mono">{props.shortLabel}</span>
    </div>
  );
}

function QuotaBarHeader(props: { quota: QuotaInfo; freeTxtCls: string }): JSX.Element {
  return (
    <div class="flex items-center justify-between gap-2 text-[11px]">
      <span class={`font-bold font-mono truncate ${props.freeTxtCls}`}>
        {formatQuotaBytes(props.quota.free_bytes)} free
      </span>
      <div class="flex items-center gap-1.5 font-mono text-slate-400 shrink-0">
        <span>of {formatQuotaBytes(props.quota.total_bytes)}</span>
        <button
          type="button"
          disabled={cloudQuotasLoadingSignal.value}
          onClick={(e) => { e.stopPropagation(); void fetchCloudQuotas(true); }}
          class="text-slate-500 hover:text-indigo-400 disabled:opacity-50 cursor-pointer"
          title="Refresh drive storage quota"
        >
          <span class={cloudQuotasLoadingSignal.value ? "animate-spin inline-flex text-indigo-400" : "inline-flex"}>
            {Icons.refresh("w-3 h-3")}
          </span>
        </button>
      </div>
    </div>
  );
}

function QuotaUsageBar(props: { quota: QuotaInfo }): JSX.Element {
  const isFull = () => props.quota.free_bytes <= 0 || props.quota.used_percent >= 95;
  const isWarn = () => !isFull() && props.quota.used_percent > 75;
  const barCls = () => (isFull() ? "bg-rose-500" : isWarn() ? "bg-amber-500" : "bg-emerald-500");
  const freeTxtCls = () => (isFull() ? "text-rose-400" : isWarn() ? "text-amber-400" : "text-emerald-400");
  return (
    <div class="bg-slate-900/65 p-3 rounded-xl border border-slate-800/80 space-y-2">
      <QuotaBarHeader quota={props.quota} freeTxtCls={freeTxtCls()} />
      <div class="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
        <div class={`h-1.5 rounded-full transition-all ${barCls()}`} style={{ width: `${Math.min(100, Math.max(2, props.quota.used_percent))}%` }} />
      </div>
      <div class="flex items-center justify-between text-[10px] text-slate-400 font-mono">
        <span>{formatQuotaBytes(props.quota.used_bytes)} used</span>
        <span>{props.quota.used_percent.toFixed(1)}%</span>
      </div>
    </div>
  );
}

export function AccountQuotaMeter(props: { hostname: string; title: string; shortLabel: string }): JSX.Element {
  const quota = () => cloudQuotasSignal.value[`${props.hostname}-${props.title}`];
  const validQuota = () => { const qv = quota(); return qv && qv.supported && qv.total_bytes > 0 ? qv : null; };
  const errQuota = () => { const qv = quota(); return qv && qv.supported && qv.error ? qv : null; };
  return (
    <div class="mt-4 flex-1 flex flex-col justify-end">
      <Show
        when={validQuota()}
        fallback={
          <Show when={errQuota()} fallback={<QuotaReadyCard shortLabel={props.shortLabel} />}>
            {(qErr) => <QuotaErrorCard error={qErr().error || ""} />}
          </Show>
        }
      >
        {(q) => <QuotaUsageBar quota={q()} />}
      </Show>
    </div>
  );
}
