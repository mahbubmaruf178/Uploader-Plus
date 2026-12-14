import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { getProviderBadge } from "@/lib/providers";
import type { AutoMotionTarget } from "@/types/app";
import { normalizeExts, getDefaultAccountForHost, getAvailableHosts } from "../helpers";
import {
  accountsSignal,
  configuredHostsComputed,
  editingTargetIdxSignal,
  editingTargetDraftSignal,
  editTargetNewExtSignal,
  updateTarget,
  startEditTarget,
  saveEditTarget,
  cancelEditTarget,
  removeTargetRow,
  showToast,
} from "../signals";

export interface TargetRuleCardProps {
  target: AutoMotionTarget;
  idx: number;
}

export default function TargetRuleCard(props: TargetRuleCardProps): JSX.Element {
  const editingDraft = () => editingTargetDraftSignal.value;
  const isEditing = () => editingTargetIdxSignal.value === props.idx && !!editingDraft();
  const accounts = () => accountsSignal.value;

  const activeHost = () => {
    const draft = editingDraft();
    return isEditing() && draft ? draft.host : props.target.host || "doodstream";
  };

  const hostAccounts = () =>
    accounts().filter((a) => a.host?.toLowerCase() === activeHost().toLowerCase());
  const fallbackHostAccounts = () => {
    const fb = editingDraft()?.fallback_host || "";
    return accounts().filter((a) => a.host?.toLowerCase() === fb.toLowerCase());
  };

  const selectableHosts = () => {
    const configured = configuredHostsComputed.value;
    const currentId = activeHost().toLowerCase();
    if (!currentId || configured.some((h) => h.id === currentId)) {
      return configured;
    }
    const fallbackMeta = getAvailableHosts().find((h) => h.id === currentId);
    return [
      ...configured,
      {
        id: currentId,
        name: `${fallbackMeta ? fallbackMeta.name : currentId} (Not Configured)`,
        icon: fallbackMeta ? fallbackMeta.icon : Icons.cloud,
      },
    ];
  };

  const isHostConfigured = () => {
    const h = String(props.target.host || "").trim().toLowerCase();
    return configuredHostsComputed.value.some((c) => c.id === h);
  };

  const targetExts = () => normalizeExts(props.target.extensions);

  const addExtToDraft = () => {
    const draft = editingDraft();
    if (!draft) return;
    const clean = String(editTargetNewExtSignal.value || "")
      .trim()
      .toLowerCase()
      .replace(/^\./, "");
    if (!clean) return;
    const curr = normalizeExts(draft.extensions);
    if (!curr.includes(clean)) {
      editingTargetDraftSignal.value = { ...draft, extensions: [...curr, clean] };
    }
    editTargetNewExtSignal.value = "";
  };

  const removeExtFromDraft = (ext: string) => {
    const draft = editingDraft();
    if (!draft) return;
    const curr = normalizeExts(draft.extensions);
    if (curr.length <= 1) {
      showToast("At least one extension is required per target", "error");
      return;
    }
    editingTargetDraftSignal.value = { ...draft, extensions: curr.filter((x) => x !== ext) };
  };

  const hostBadgeLabel = (host?: string): JSX.Element => {
    const badge = getProviderBadge(host || "doodstream");
    return (
      <span class="inline-flex items-center gap-1">
        {badge.icon("w-3 h-3")}
        <span>{badge.upperLabel}</span>
      </span>
    );
  };

  return (
    <div
      class={`p-3.5 rounded-xl border transition-all ${
        isEditing()
          ? "bg-indigo-950/20 border-indigo-500/50"
          : props.target.enabled !== false
          ? "bg-slate-900/70 border-slate-800/90"
          : "bg-slate-950/50 border-slate-800/40 opacity-60"
      }`}
    >
      <Show
        when={isEditing() && editingDraft()}
        fallback={
          <div class="space-y-2">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-3">
                {/* Per-Target Enable Toggle */}
                <label class="flex items-center cursor-pointer select-none" title="Toggle this target rule">
                  <input
                    type="checkbox"
                    checked={props.target.enabled !== false}
                    onChange={(e) => updateTarget(props.idx, { enabled: e.currentTarget.checked }, true)}
                    class="sr-only"
                  />
                  <div class={`am-toggle-track ${props.target.enabled !== false ? "am-toggle-on" : ""}`}>
                    <div class="am-toggle-thumb" />
                  </div>
                </label>

                <span class="text-xs font-mono font-bold text-slate-500">#{props.idx + 1}</span>
                <span class={`am-host-badge ${getProviderBadge(props.target.host || "doodstream").cls}`}>
                  {hostBadgeLabel(props.target.host)}
                </span>
                <Show when={!isHostConfigured()}>
                  <span
                    class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300"
                    title="No account is currently configured for this host in Host Manager"
                  >
                    (Not Configured)
                  </span>
                </Show>
                <div class="text-xs text-slate-200 font-semibold">
                  Account:{" "}
                  <span class="text-indigo-300 font-mono">
                    {props.target.account_title || getDefaultAccountForHost(props.target.host, accounts())}
                  </span>
                </div>
                <div class="text-xs text-slate-400">
                  Folder:{" "}
                  <span class="font-mono text-slate-300">
                    {props.target.folder_id || "Root (Default)"}
                  </span>
                </div>
              </div>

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
            </div>

            {/* Per-Target Extensions Badges */}
            <div class="flex flex-wrap items-center gap-1.5 pl-1">
              <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                Extensions:
              </span>
              <For each={targetExts()}>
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
                  {props.target.fallback_account_title
                    ? ` (${props.target.fallback_account_title})`
                    : ""}
                </span>
              </Show>
            </div>
          </div>
        }
      >
        {(draft) => (
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                {Icons.edit("w-3.5 h-3.5")} <span>Editing Target #{props.idx + 1}</span>
              </span>
              <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={draft().enabled !== false}
                  onChange={(e) => {
                    editingTargetDraftSignal.value = { ...draft(), enabled: e.currentTarget.checked };
                  }}
                />
                <span>Enabled</span>
              </label>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div class="sm:col-span-4">
                <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">
                  Host
                </label>
                <select
                  value={draft().host}
                  onChange={(e) => {
                    const nextHost = e.currentTarget.value;
                    editingTargetDraftSignal.value = {
                      ...draft(),
                      host: nextHost,
                      account_title: getDefaultAccountForHost(nextHost, accounts()),
                      folder_id: "",
                    };
                  }}
                  class="am-input text-xs"
                >
                  <For each={selectableHosts()}>
                    {(h) => (
                      <option value={h.id} selected={draft().host === h.id}>
                        {h.name}
                      </option>
                    )}
                  </For>
                </select>
              </div>

              <div class="sm:col-span-4">
                <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">
                  Account
                </label>
                <select
                  value={draft().account_title}
                  onChange={(e) => {
                    editingTargetDraftSignal.value = { ...draft(), account_title: e.currentTarget.value };
                  }}
                  class="am-input text-xs"
                >
                  <Show
                    when={hostAccounts().length > 0}
                    fallback={
                      <option
                        value={draft().account_title || getDefaultAccountForHost(draft().host, accounts())}
                        selected
                      >
                        {draft().account_title || getDefaultAccountForHost(draft().host, accounts())}
                      </option>
                    }
                  >
                    <For each={hostAccounts()}>
                      {(acc) => (
                        <option value={acc.title} selected={draft().account_title === acc.title}>
                          {acc.title}
                        </option>
                      )}
                    </For>
                  </Show>
                </select>
              </div>

              <div class="sm:col-span-4">
                <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">
                  Remote Folder ID
                </label>
                <input
                  type="text"
                  placeholder="Root folder"
                  value={draft().folder_id || ""}
                  onInput={(e) => {
                    editingTargetDraftSignal.value = { ...draft(), folder_id: e.currentTarget.value };
                  }}
                  class="am-input font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">
                Extensions for Target #{props.idx + 1}
              </label>
              <div class="am-tag-container">
                <For each={normalizeExts(draft().extensions)}>
                  {(ext) => (
                    <span class="am-tag">
                      <span class="am-tag-dot" />
                      <span class="font-mono uppercase font-bold text-xs">.{ext}</span>
                      <button
                        type="button"
                        onClick={() => removeExtFromDraft(ext)}
                        class="am-tag-close flex items-center justify-center"
                      >
                        {Icons.close("w-2.5 h-2.5")}
                      </button>
                    </span>
                  )}
                </For>
                <div class="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Add ext..."
                    value={editTargetNewExtSignal.value}
                    onInput={(e) => {
                      editTargetNewExtSignal.value = e.currentTarget.value;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addExtToDraft();
                      }
                    }}
                    class="am-tag-input"
                  />
                  <button
                    type="button"
                    onClick={addExtToDraft}
                    class="px-2 py-0.5 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded cursor-pointer flex items-center"
                  >
                    {Icons.plus("w-3 h-3")}
                  </button>
                </div>
              </div>
            </div>

            {/* Account Rotation & Backup Host Failover */}
            <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2.5">
              <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-200 font-semibold">
                <input
                  type="checkbox"
                  checked={Boolean(draft().rotate_accounts)}
                  onChange={(e) => {
                    editingTargetDraftSignal.value = {
                      ...draft(),
                      rotate_accounts: e.currentTarget.checked,
                    };
                  }}
                  class="accent-indigo-500"
                />
                <span>Auto-rotate across other accounts on this host on failure/quota</span>
              </label>

              <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div class="sm:col-span-4">
                  <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">
                    Backup Failover Host
                  </label>
                  <select
                    value={draft().fallback_host || ""}
                    onChange={(e) => {
                      const nextFb = e.currentTarget.value;
                      editingTargetDraftSignal.value = {
                        ...draft(),
                        fallback_host: nextFb,
                        fallback_account_title: nextFb
                          ? getDefaultAccountForHost(nextFb, accounts())
                          : "",
                        fallback_folder_id: "",
                      };
                    }}
                    class="am-input text-xs"
                  >
                    <option value="">None (No Failover)</option>
                    <For each={configuredHostsComputed.value}>
                      {(h) => (
                        <option value={h.id} selected={draft().fallback_host === h.id}>
                          {h.name}
                        </option>
                      )}
                    </For>
                  </select>
                </div>
                <Show when={draft().fallback_host}>
                  <div class="sm:col-span-4">
                    <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">
                      Backup Account
                    </label>
                    <select
                      value={draft().fallback_account_title || ""}
                      onChange={(e) => {
                        editingTargetDraftSignal.value = {
                          ...draft(),
                          fallback_account_title: e.currentTarget.value,
                        };
                      }}
                      class="am-input text-xs"
                    >
                      <For each={fallbackHostAccounts()}>
                        {(acc) => (
                          <option
                            value={acc.title}
                            selected={draft().fallback_account_title === acc.title}
                          >
                            {acc.title}
                          </option>
                        )}
                      </For>
                    </select>
                  </div>
                  <div class="sm:col-span-4">
                    <label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">
                      Backup Folder ID
                    </label>
                    <input
                      type="text"
                      placeholder="Root folder"
                      value={draft().fallback_folder_id || ""}
                      onInput={(e) => {
                        editingTargetDraftSignal.value = {
                          ...draft(),
                          fallback_folder_id: e.currentTarget.value,
                        };
                      }}
                      class="am-input font-mono text-xs"
                    />
                  </div>
                </Show>
              </div>
            </div>

            <div class="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => saveEditTarget(props.idx)}
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer flex items-center gap-1.5"
              >
                {Icons.save("w-3.5 h-3.5")} <span>Save Target</span>
              </button>
              <button
                type="button"
                onClick={cancelEditTarget}
                class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
