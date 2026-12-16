import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { getProviderBadge } from "@/lib/providers";
import type { AutoMotionTarget } from "@/types/app";
import { getDefaultAccountForHost, normalizeExts } from "../../helpers";
import { accountsSignal, removeTargetRow, startEditTarget, updateTarget } from "../../signals";

function HostBadgeLabel(props: { host?: string }): JSX.Element {
  const badge = () => getProviderBadge(props.host || "doodstream");
  return (
    <span class={`am-host-badge ${badge().cls}`}>
      <span class="inline-flex items-center gap-1">
        {badge().icon("w-3 h-3")}
        <span>{badge().upperLabel}</span>
      </span>
    </span>
  );
}

function TargetEnableToggle(props: { idx: number; enabled: boolean }): JSX.Element {
  return (
    <label class="flex items-center cursor-pointer select-none" title="Toggle this target rule">
      <input
        type="checkbox"
        checked={props.enabled}
        onChange={(e) => updateTarget(props.idx, { enabled: e.currentTarget.checked }, true)}
        class="sr-only"
      />
      <div class={`am-toggle-track ${props.enabled ? "am-toggle-on" : ""}`}>
        <div class="am-toggle-thumb" />
      </div>
    </label>
  );
}

function TargetRuleInfo(props: { target: AutoMotionTarget; idx: number; isHostConfigured: boolean }): JSX.Element {
  const accName = () =>
    props.target.account_title || getDefaultAccountForHost(props.target.host, accountsSignal.value);
  return (
    <div class="flex flex-wrap items-center gap-3">
      <TargetEnableToggle idx={props.idx} enabled={props.target.enabled !== false} />
      <span class="text-xs font-mono font-bold text-slate-500">#{props.idx + 1}</span>
      <HostBadgeLabel host={props.target.host} />
      <Show when={!props.isHostConfigured}>
        <span
          class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300"
          title="No account is currently configured for this host in Host Manager"
        >
          (Not Configured)
        </span>
      </Show>
      <div class="text-xs text-slate-200 font-semibold">
        Account: <span class="text-indigo-300 font-mono">{accName()}</span>
      </div>
      <div class="text-xs text-slate-400">
        Folder: <span class="font-mono text-slate-300">{props.target.folder_id || "Root (Default)"}</span>
      </div>
    </div>
  );
}

function TargetRuleActions(props: { idx: number }): JSX.Element {
  return (
    <div class="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={() => startEditTarget(props.idx)}
        class="px-2.5 py-1.5 rounded-lg text-xs font-bold text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 transition-colors cursor-pointer flex items-center gap-1.5"
        title="Edit target host"
      >
        {Icons.edit("w-3 h-3")} <span>Edit</span>
      </button>
      <button
        type="button"
        onClick={() => void removeTargetRow(props.idx)}
        title="Delete target host"
        class="px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-colors cursor-pointer flex items-center gap-1.5"
      >
        {Icons.trash("w-3 h-3")} <span>Delete</span>
      </button>
    </div>
  );
}

function TargetRuleBadges(props: { target: AutoMotionTarget }): JSX.Element {
  const exts = () => normalizeExts(props.target.extensions);
  return (
    <div class="flex flex-wrap items-center gap-1.5 pl-1">
      <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">Extensions:</span>
      <For each={exts()}>
        {(ext) => (
          <span class="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700/70 text-[10px] font-mono font-bold text-indigo-300 uppercase">
            .{ext}
          </span>
        )}
      </For>
      <Show when={props.target.rotate_accounts}>
        <span class="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
          Auto-Rotate Accounts
        </span>
      </Show>
      <Show when={props.target.fallback_host}>
        <span class="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] font-bold text-amber-300">
          Failover → {props.target.fallback_host}
          {props.target.fallback_account_title ? ` (${props.target.fallback_account_title})` : ""}
        </span>
      </Show>
    </div>
  );
}

export function TargetRuleSummary(props: {
  target: AutoMotionTarget;
  idx: number;
  isHostConfigured: boolean;
}): JSX.Element {
  return (
    <div class="space-y-2">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <TargetRuleInfo target={props.target} idx={props.idx} isHostConfigured={props.isHostConfigured} />
        <TargetRuleActions idx={props.idx} />
      </div>
      <TargetRuleBadges target={props.target} />
    </div>
  );
}
