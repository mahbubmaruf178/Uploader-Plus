import { For, Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { getDefaultAccountForHost } from "../../helpers";
import { updateNewTargetDraft, useAddTarget } from "./useAddTarget";

function NoHostsHint(): JSX.Element {
  return (
    <p class="mt-1 text-[10px] text-amber-400">
      Add accounts in{" "}
      <A href="/host" class="underline font-bold hover:text-amber-300">Host Manager</A> first.
    </p>
  );
}

function HostSelectField(): JSX.Element {
  const { draft, accounts, configuredHosts } = useAddTarget();
  const onHostChange = (nextHost: string) =>
    updateNewTargetDraft({
      host: nextHost,
      account_title: getDefaultAccountForHost(nextHost, accounts()),
      folder_id: "",
    });

  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Host</label>
      <select value={draft().host} disabled={configuredHosts().length === 0} onChange={(e) => onHostChange(e.currentTarget.value)} class="am-input text-xs">
        <Show when={configuredHosts().length > 0} fallback={<option value="">None</option>}>
          <For each={configuredHosts()}>
            {(h) => <option value={h.id} selected={draft().host === h.id}>{h.name}</option>}
          </For>
        </Show>
      </select>
      <Show when={configuredHosts().length === 0}><NoHostsHint /></Show>
    </div>
  );
}

function AccountSelectField(): JSX.Element {
  const { draft, accounts, hostAccounts } = useAddTarget();
  const fallbackTitle = () => getDefaultAccountForHost(draft().host, accounts());

  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Account Title
      </label>
      <select
        value={draft().account_title}
        onChange={(e) => updateNewTargetDraft({ account_title: e.currentTarget.value })}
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
          <option value={fallbackTitle()} selected={draft().account_title === fallbackTitle()}>
            {fallbackTitle()}
          </option>
        </Show>
      </select>
    </div>
  );
}

function FolderIdField(): JSX.Element {
  const { draft } = useAddTarget();
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Folder ID (Optional)
      </label>
      <input
        type="text"
        placeholder="Root folder"
        value={draft().folder_id || ""}
        onInput={(e) => updateNewTargetDraft({ folder_id: e.currentTarget.value })}
        class="am-input font-mono text-xs"
      />
    </div>
  );
}

export function AddTargetPrimaryFields(): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
      <HostSelectField />
      <AccountSelectField />
      <FolderIdField />
    </div>
  );
}
