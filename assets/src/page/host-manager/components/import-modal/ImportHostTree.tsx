import { For, Show, type JSX } from "solid-js";
import { Icons, getHostIcon } from "@/components/Icons";
import type { HostAccount } from "@/types/app";
import { getHostMeta } from "../../helpers";
import {
  importParsedConfigSignal,
  importSelectedAccountsSignal,
  importSelectedHostsSignal,
  selectAllImport,
  toggleImportAccount,
  toggleImportHost,
} from "../../signals";
import type { ParsedImportHostEntry } from "../../state";

function ImportAccountRow(props: { hostKey: string; acc: HostAccount; checked: boolean }): JSX.Element {
  const hint = () => props.acc.username || props.acc.host || props.acc.email || (props.acc.api_key ? "API Key Configured" : "");
  return (
    <label class="flex items-center justify-between p-2 rounded-lg hover:bg-slate-800/50 cursor-pointer select-none text-xs">
      <div class="flex items-center gap-2.5 min-w-0">
        <input
          type="checkbox"
          checked={props.checked}
          onChange={(e) => toggleImportAccount(props.hostKey, props.acc.title, e.currentTarget.checked)}
          class="w-3.5 h-3.5 rounded text-indigo-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer shrink-0"
        />
        <span class="font-semibold text-slate-200 truncate">{props.acc.title}</span>
      </div>
      <span class="text-[10px] text-slate-500 font-mono shrink-0 ml-2">{hint()}</span>
    </label>
  );
}

function HostIconBadge(props: { hostKey: string; icon: unknown }): JSX.Element {
  return (
    <span class="shrink-0 flex items-center text-slate-300">
      {typeof props.icon === "function" ? props.icon("w-4 h-4") : getHostIcon(props.hostKey, "w-4 h-4")}
    </span>
  );
}

function ExpandAccountsBtn(props: { expanded: boolean; onClick: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={props.onClick}
      class="px-2 py-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors shrink-0 inline-flex items-center gap-1"
    >
      <span>{props.expanded ? "Hide Accounts" : "View Accounts"}</span>
      <span>{props.expanded ? Icons.chevronUp("w-3 h-3") : Icons.chevronDown("w-3 h-3")}</span>
    </button>
  );
}

function ImportHostHeaderRow(props: {
  entry: ParsedImportHostEntry;
  checked: boolean;
  selectedCount: number;
  expanded: boolean;
  onToggleExpand: () => void;
}): JSX.Element {
  const meta = () => getHostMeta(props.entry.key);
  return (
    <div class="flex items-center justify-between p-3">
      <label class="flex items-center gap-3 cursor-pointer select-none min-w-0 flex-1">
        <input
          type="checkbox"
          checked={props.checked}
          onChange={(e) => toggleImportHost(props.entry.key, e.currentTarget.checked)}
          class="w-4 h-4 rounded text-indigo-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer shrink-0"
        />
        <HostIconBadge hostKey={props.entry.key} icon={meta()?.icon} />
        <div class="min-w-0">
          <span class="text-xs font-bold text-white">{meta()?.label || props.entry.key}</span>
          <span class="text-[10px] text-slate-400 ml-2">({props.selectedCount}/{props.entry.accounts?.length || 0} accounts)</span>
        </div>
      </label>
      <ExpandAccountsBtn expanded={props.expanded} onClick={props.onToggleExpand} />
    </div>
  );
}

function ImportAccountsList(props: { entry: ParsedImportHostEntry; hostChecked: boolean; accSelection: Record<string, boolean> }): JSX.Element {
  return (
    <div class="px-3 pb-3 pt-1 border-t border-slate-800/80 space-y-1.5 bg-slate-950/40 rounded-b-xl">
      <For each={props.entry.accounts}>
        {(acc) => <ImportAccountRow hostKey={props.entry.key} acc={acc} checked={props.hostChecked && !!props.accSelection[acc.title]} />}
      </For>
    </div>
  );
}

function ImportHostItem(props: { entry: ParsedImportHostEntry; expanded: boolean; onToggleExpand: () => void }): JSX.Element {
  const isHostChecked = () => !!importSelectedHostsSignal.value[props.entry.key];
  const accSelection = () => importSelectedAccountsSignal.value[props.entry.key] || {};
  const selectedCount = () => Object.values(accSelection()).filter(Boolean).length;
  return (
    <div class={`rounded-xl border transition-all ${isHostChecked() ? "bg-slate-900/80 border-slate-700/80" : "bg-slate-900/30 border-slate-800/60 opacity-60"}`}>
      <ImportHostHeaderRow entry={props.entry} checked={isHostChecked()} selectedCount={selectedCount()} expanded={props.expanded} onToggleExpand={props.onToggleExpand} />
      <Show when={props.expanded}>
        <ImportAccountsList entry={props.entry} hostChecked={isHostChecked()} accSelection={accSelection()} />
      </Show>
    </div>
  );
}

export function ImportHostTree(props: {
  entries: ParsedImportHostEntry[];
  totalSelected: number;
  expandedHosts: Record<string, boolean>;
  onToggleExpand: (key: string) => void;
}): JSX.Element {
  return (
    <>
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-slate-800">
        <div class="flex items-center gap-2">
          <span class="text-xs font-bold text-slate-200 uppercase tracking-wider">Select Hosts to Import</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            {props.totalSelected} of {importParsedConfigSignal.value?.totalAccounts ?? 0} accounts chosen
          </span>
        </div>
        <div class="flex items-center gap-2 text-xs">
          <button type="button" onClick={() => selectAllImport(true)} class="text-indigo-400 hover:text-indigo-300 font-semibold">Select All</button>
          <span class="text-slate-600">·</span>
          <button type="button" onClick={() => selectAllImport(false)} class="text-slate-400 hover:text-slate-300 font-semibold">Deselect All</button>
        </div>
      </div>
      <div class="space-y-2">
        <For each={props.entries}>
          {(h) => <ImportHostItem entry={h} expanded={!!props.expandedHosts[h.key]} onToggleExpand={() => props.onToggleExpand(h.key)} />}
        </For>
      </div>
    </>
  );
}
