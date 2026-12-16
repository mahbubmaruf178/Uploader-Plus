import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { AutoMotionTarget } from "@/types/app";
import { getDefaultAccountForHost, normalizeExts } from "../../helpers";
import {
  accountsSignal,
  cancelEditTarget,
  configuredHostsComputed,
  editingTargetDraftSignal,
  editTargetNewExtSignal,
  saveEditTarget,
} from "../../signals";
import { addDraftExtension, getSelectableHosts, removeDraftExtension } from "./useTargetRule";

function patchDraft(patch: Partial<AutoMotionTarget>): void {
  const cur = editingTargetDraftSignal.value;
  if (cur) editingTargetDraftSignal.value = { ...cur, ...patch };
}

function TargetEditorHeader(props: { idx: number; enabled: boolean }): JSX.Element {
  return (
    <div class="flex items-center justify-between">
      <span class="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
        {Icons.edit("w-3.5 h-3.5")} <span>Editing Target #{props.idx + 1}</span>
      </span>
      <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
        <input type="checkbox" checked={props.enabled} onChange={(e) => patchDraft({ enabled: e.currentTarget.checked })} />
        <span>Enabled</span>
      </label>
    </div>
  );
}

function TargetHostSelect(props: { host: string; activeHost: string }): JSX.Element {
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Host</label>
      <select
        value={props.host}
        onChange={(e) => {
          const nextHost = e.currentTarget.value;
          patchDraft({ host: nextHost, account_title: getDefaultAccountForHost(nextHost, accountsSignal.value), folder_id: "" });
        }}
        class="am-input text-xs"
      >
        <For each={getSelectableHosts(props.activeHost)}>
          {(h) => <option value={h.id} selected={props.host === h.id}>{h.name}</option>}
        </For>
      </select>
    </div>
  );
}

type AccountOption = { title?: string };

function TargetAccountSelect(props: { host: string; accountTitle: string; hostAccounts: AccountOption[] }): JSX.Element {
  const def = () => props.accountTitle || getDefaultAccountForHost(props.host, accountsSignal.value);
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Account</label>
      <select value={props.accountTitle} onChange={(e) => patchDraft({ account_title: e.currentTarget.value })} class="am-input text-xs">
        <Show when={props.hostAccounts.length > 0} fallback={<option value={def()} selected>{def()}</option>}>
          <For each={props.hostAccounts}>
            {(acc) => <option value={acc.title || ""} selected={props.accountTitle === acc.title}>{acc.title || ""}</option>}
          </For>
        </Show>
      </select>
    </div>
  );
}

function TargetFolderInput(props: { folderId: string }): JSX.Element {
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Remote Folder ID</label>
      <input
        type="text"
        placeholder="Root folder"
        value={props.folderId}
        onInput={(e) => patchDraft({ folder_id: e.currentTarget.value })}
        class="am-input font-mono text-xs"
      />
    </div>
  );
}

function ExtAddControls(): JSX.Element {
  return (
    <div class="flex items-center gap-1.5">
      <input
        type="text"
        placeholder="Add ext..."
        value={editTargetNewExtSignal.value}
        onInput={(e) => { editTargetNewExtSignal.value = e.currentTarget.value; }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addDraftExtension(); } }}
        class="am-tag-input"
      />
      <button type="button" onClick={addDraftExtension} class="px-2 py-0.5 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded cursor-pointer flex items-center">
        {Icons.plus("w-3 h-3")}
      </button>
    </div>
  );
}

function TargetExtensionsEditor(props: { idx: number; extensions?: string[] }): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Extensions for Target #{props.idx + 1}</label>
      <div class="am-tag-container">
        <For each={normalizeExts(props.extensions)}>
          {(ext) => (
            <span class="am-tag">
              <span class="am-tag-dot" />
              <span class="font-mono uppercase font-bold text-xs">.{ext}</span>
              <button type="button" onClick={() => removeDraftExtension(ext)} class="am-tag-close flex items-center justify-center">{Icons.close("w-2.5 h-2.5")}</button>
            </span>
          )}
        </For>
        <ExtAddControls />
      </div>
    </div>
  );
}

function FailoverHostSelect(props: { fallbackHost: string }): JSX.Element {
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Backup Failover Host</label>
      <select
        value={props.fallbackHost}
        onChange={(e) => {
          const fb = e.currentTarget.value;
          patchDraft({ fallback_host: fb, fallback_account_title: fb ? getDefaultAccountForHost(fb, accountsSignal.value) : "", fallback_folder_id: "" });
        }}
        class="am-input text-xs"
      >
        <option value="">None (No Failover)</option>
        <For each={configuredHostsComputed.value}>
          {(h) => <option value={h.id} selected={props.fallbackHost === h.id}>{h.name}</option>}
        </For>
      </select>
    </div>
  );
}

function FailoverAccountField(props: { accountTitle: string; fallbackAccounts: AccountOption[] }): JSX.Element {
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Backup Account</label>
      <select value={props.accountTitle} onChange={(e) => patchDraft({ fallback_account_title: e.currentTarget.value })} class="am-input text-xs">
        <For each={props.fallbackAccounts}>
          {(acc) => <option value={acc.title || ""} selected={props.accountTitle === acc.title}>{acc.title || ""}</option>}
        </For>
      </select>
    </div>
  );
}

function FailoverFolderField(props: { folderId: string }): JSX.Element {
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Backup Folder ID</label>
      <input type="text" placeholder="Root folder" value={props.folderId} onInput={(e) => patchDraft({ fallback_folder_id: e.currentTarget.value })} class="am-input font-mono text-xs" />
    </div>
  );
}

function TargetFailoverSection(props: { draft: AutoMotionTarget; fallbackAccounts: AccountOption[] }): JSX.Element {
  return (
    <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2.5">
      <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-200 font-semibold">
        <input type="checkbox" checked={Boolean(props.draft.rotate_accounts)} onChange={(e) => patchDraft({ rotate_accounts: e.currentTarget.checked })} class="accent-indigo-500" />
        <span>Auto-rotate across other accounts on this host on failure/quota</span>
      </label>
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <FailoverHostSelect fallbackHost={props.draft.fallback_host || ""} />
        <Show when={props.draft.fallback_host}>
          <FailoverAccountField accountTitle={props.draft.fallback_account_title || ""} fallbackAccounts={props.fallbackAccounts} />
          <FailoverFolderField folderId={props.draft.fallback_folder_id || ""} />
        </Show>
      </div>
    </div>
  );
}

function TargetEditorActions(props: { idx: number }): JSX.Element {
  return (
    <div class="flex items-center justify-end gap-2">
      <button type="button" onClick={() => saveEditTarget(props.idx)} class="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer flex items-center gap-1.5">
        {Icons.save("w-3.5 h-3.5")} <span>Save Target</span>
      </button>
      <button type="button" onClick={cancelEditTarget} class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer">
        Cancel
      </button>
    </div>
  );
}

export function TargetRuleEditor(props: {
  idx: number;
  draft: AutoMotionTarget;
  activeHost: string;
  hostAccounts: AccountOption[];
  fallbackAccounts: AccountOption[];
}): JSX.Element {
  return (
    <div class="space-y-3">
      <TargetEditorHeader idx={props.idx} enabled={props.draft.enabled !== false} />
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <TargetHostSelect host={props.draft.host} activeHost={props.activeHost} />
        <TargetAccountSelect host={props.draft.host} accountTitle={props.draft.account_title} hostAccounts={props.hostAccounts} />
        <TargetFolderInput folderId={props.draft.folder_id || ""} />
      </div>
      <TargetExtensionsEditor idx={props.idx} extensions={props.draft.extensions} />
      <TargetFailoverSection draft={props.draft} fallbackAccounts={props.fallbackAccounts} />
      <TargetEditorActions idx={props.idx} />
    </div>
  );
}
