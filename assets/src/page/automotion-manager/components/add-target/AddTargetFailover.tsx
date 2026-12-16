import { For, Show, type JSX } from "solid-js";
import { getDefaultAccountForHost } from "../../helpers";
import { updateNewTargetDraft, useAddTarget } from "./useAddTarget";

function BackupHostSelect(): JSX.Element {
  const { draft, accounts, configuredHosts } = useAddTarget();

  const onBackupHostChange = (nextFb: string) => {
    updateNewTargetDraft({
      fallback_host: nextFb,
      fallback_account_title: nextFb ? getDefaultAccountForHost(nextFb, accounts()) : "",
      fallback_folder_id: "",
    });
  };

  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Backup Failover Host (Optional)
      </label>
      <select
        value={draft().fallback_host || ""}
        onChange={(e) => onBackupHostChange(e.currentTarget.value)}
        class="am-input text-xs"
      >
        <option value="">None (No Failover)</option>
        <For each={configuredHosts()}>
          {(h) => <option value={h.id} selected={draft().fallback_host === h.id}>{h.name}</option>}
        </For>
      </select>
    </div>
  );
}

function BackupAccountSelect(): JSX.Element {
  const { draft, fallbackHostAccounts } = useAddTarget();
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Backup Account
      </label>
      <select
        value={draft().fallback_account_title || ""}
        onChange={(e) => updateNewTargetDraft({ fallback_account_title: e.currentTarget.value })}
        class="am-input text-xs"
      >
        <For each={fallbackHostAccounts()}>
          {(acc) => (
            <option value={acc.title} selected={draft().fallback_account_title === acc.title}>
              {acc.title}
            </option>
          )}
        </For>
      </select>
    </div>
  );
}

function BackupFolderInput(): JSX.Element {
  const { draft } = useAddTarget();
  return (
    <div class="sm:col-span-4">
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Backup Folder ID
      </label>
      <input
        type="text"
        placeholder="Root folder"
        value={draft().fallback_folder_id || ""}
        onInput={(e) => updateNewTargetDraft({ fallback_folder_id: e.currentTarget.value })}
        class="am-input font-mono text-xs"
      />
    </div>
  );
}

export function AddTargetFailover(): JSX.Element {
  const { draft } = useAddTarget();
  return (
    <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2.5">
      <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-200 font-semibold">
        <input
          type="checkbox"
          checked={Boolean(draft().rotate_accounts)}
          onChange={(e) => updateNewTargetDraft({ rotate_accounts: e.currentTarget.checked })}
          class="accent-indigo-500"
        />
        <span>Auto-rotate across other accounts on this host if quota/rate limit or error occurs</span>
      </label>
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <BackupHostSelect />
        <Show when={draft().fallback_host}>
          <BackupAccountSelect />
          <BackupFolderInput />
        </Show>
      </div>
    </div>
  );
}
