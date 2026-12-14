import { For, Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import { normalizeExts, getDefaultAccountForHost } from "../helpers";
import {
  showAddTargetFormSignal,
  newTargetDraftSignal,
  newTargetNewExtSignal,
  accountsSignal,
  configuredHostsComputed,
  submitAddTargetForm,
  showToast,
} from "../signals";

export default function AddTargetPanel(): JSX.Element {
  const draft = () => newTargetDraftSignal.value;
  const newExt = () => newTargetNewExtSignal.value;
  const accounts = () => accountsSignal.value;
  const configuredHosts = () => configuredHostsComputed.value;
  const hostAccounts = () =>
    accounts().filter((a) => a.host?.toLowerCase() === draft().host.toLowerCase());
  const fallbackHostAccounts = () =>
    accounts().filter(
      (a) => a.host?.toLowerCase() === (draft().fallback_host || "").toLowerCase()
    );

  const addExt = () => {
    const clean = String(newExt() || "").trim().toLowerCase().replace(/^\./, "");
    if (!clean) return;
    const current = draft();
    const curr = normalizeExts(current.extensions);
    if (!curr.includes(clean)) {
      newTargetDraftSignal.value = { ...current, extensions: [...curr, clean] };
    }
    newTargetNewExtSignal.value = "";
  };

  const removeExt = (ext: string) => {
    const current = draft();
    const curr = normalizeExts(current.extensions);
    if (curr.length <= 1) {
      showToast("At least one extension is required per target", "error");
      return;
    }
    newTargetDraftSignal.value = { ...current, extensions: curr.filter((x) => x !== ext) };
  };

  return (
    <Show when={showAddTargetFormSignal.value}>
      <div class="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/40 space-y-3 animate-fadeIn">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
            {Icons.plus("w-3.5 h-3.5")} <span>Add New Target Rule</span>
          </span>
          <div class="flex items-center gap-3">
            <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
              <input
                type="checkbox"
                checked={draft().enabled !== false}
                onChange={(e) => {
                  newTargetDraftSignal.value = { ...draft(), enabled: e.currentTarget.checked };
                }}
              />
              <span>Enabled</span>
            </label>
            <button
              type="button"
              onClick={() => {
                showAddTargetFormSignal.value = false;
              }}
              class="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              {Icons.close("w-3.5 h-3.5")} <span>Cancel</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div class="sm:col-span-4">
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Host
            </label>
            <select
              value={draft().host}
              disabled={configuredHosts().length === 0}
              onChange={(e) => {
                const nextHost = e.currentTarget.value;
                newTargetDraftSignal.value = {
                  ...draft(),
                  host: nextHost,
                  account_title: getDefaultAccountForHost(nextHost, accounts()),
                  folder_id: "",
                };
              }}
              class="am-input text-xs"
            >
              <Show
                when={configuredHosts().length > 0}
                fallback={<option value="">None</option>}
              >
                <For each={configuredHosts()}>
                  {(h) => (
                    <option value={h.id} selected={draft().host === h.id}>
                      {h.name}
                    </option>
                  )}
                </For>
              </Show>
            </select>
            <Show when={configuredHosts().length === 0}>
              <p class="mt-1 text-[10px] text-amber-400">
                Add accounts in{" "}
                <A href="/host" class="underline font-bold hover:text-amber-300">
                  Host Manager
                </A>{" "}
                first.
              </p>
            </Show>
          </div>

          <div class="sm:col-span-4">
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Account Title
            </label>
            <select
              value={draft().account_title}
              onChange={(e) => {
                newTargetDraftSignal.value = { ...draft(), account_title: e.currentTarget.value };
              }}
              class="am-input text-xs"
            >
              <For each={hostAccounts()}>
                {(acc) => (
                  <option value={acc.title} selected={draft().account_title === acc.title}>
                    {acc.title}
                  </option>
                )}
              </For>
              <Show when={hostAccounts().length === 0}>
                <option
                  value={getDefaultAccountForHost(draft().host, accounts())}
                  selected={draft().account_title === getDefaultAccountForHost(draft().host, accounts())}
                >
                  {getDefaultAccountForHost(draft().host, accounts())}
                </option>
              </Show>
            </select>
          </div>

          <div class="sm:col-span-4">
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Folder ID (Optional)
            </label>
            <input
              type="text"
              placeholder="Root folder"
              value={draft().folder_id || ""}
              onInput={(e) => {
                newTargetDraftSignal.value = { ...draft(), folder_id: e.currentTarget.value };
              }}
              class="am-input font-mono text-xs"
            />
          </div>
        </div>

        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            Extensions for this Target
          </label>
          <div class="am-tag-container">
            <For each={normalizeExts(draft().extensions)}>
              {(ext) => (
                <span class="am-tag">
                  <span class="am-tag-dot" />
                  <span class="font-mono uppercase font-bold text-xs">.{ext}</span>
                  <button
                    type="button"
                    onClick={() => removeExt(ext)}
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
                value={newExt()}
                onInput={(e) => {
                  newTargetNewExtSignal.value = e.currentTarget.value;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addExt();
                  }
                }}
                class="am-tag-input"
              />
              <button
                type="button"
                onClick={addExt}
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
                newTargetDraftSignal.value = {
                  ...draft(),
                  rotate_accounts: e.currentTarget.checked,
                };
              }}
              class="accent-indigo-500"
            />
            <span>Auto-rotate across other accounts on this host if quota/rate limit or error occurs</span>
          </label>

          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div class="sm:col-span-4">
              <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Backup Failover Host (Optional)
              </label>
              <select
                value={draft().fallback_host || ""}
                onChange={(e) => {
                  const nextFb = e.currentTarget.value;
                  newTargetDraftSignal.value = {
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
                <For each={configuredHosts()}>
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
                <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Backup Account
                </label>
                <select
                  value={draft().fallback_account_title || ""}
                  onChange={(e) => {
                    newTargetDraftSignal.value = {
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
                <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Backup Folder ID
                </label>
                <input
                  type="text"
                  placeholder="Root folder"
                  value={draft().fallback_folder_id || ""}
                  onInput={(e) => {
                    newTargetDraftSignal.value = {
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

        <div class="flex justify-end">
          <button
            type="button"
            disabled={configuredHosts().length === 0}
            onClick={submitAddTargetForm}
            class="py-2 px-4 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-colors cursor-pointer flex items-center gap-1.5"
          >
            {Icons.check("w-3.5 h-3.5")} <span>Add Target to List</span>
          </button>
        </div>
      </div>
    </Show>
  );
}
