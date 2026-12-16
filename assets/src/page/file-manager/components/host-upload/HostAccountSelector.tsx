import { For, Show, type JSX } from "solid-js";

interface HostSelectProps {
  hostname: string;
  disabled: boolean;
  providers: Array<{ id: string; label: string }>;
  onChange: (host: string) => void;
}

function HostSelectField(props: HostSelectProps): JSX.Element {
  return (
    <div class="space-y-1">
      <label class="text-[11px] font-semibold text-slate-400 block">Host Provider</label>
      <select
        value={props.hostname}
        onChange={(e) => props.onChange(e.currentTarget.value)}
        disabled={props.disabled}
        class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 outline-none cursor-pointer font-medium"
      >
        <For each={props.providers}>
          {(p) => <option value={p.id} selected={props.hostname === p.id}>{p.label}</option>}
        </For>
        <option value="all" selected={props.hostname === "all"}>All Configured Hosts</option>
      </select>
    </div>
  );
}

interface AccountSelectProps {
  accountTitle: string;
  disabled: boolean;
  accounts: Array<{ title?: string }>;
  onChange: (acc: string) => void;
}

function AccountSelectField(props: AccountSelectProps): JSX.Element {
  return (
    <div class="space-y-1">
      <label class="text-[11px] font-semibold text-slate-400 block">Account</label>
      <select
        value={props.accountTitle}
        onChange={(e) => props.onChange(e.currentTarget.value)}
        disabled={props.disabled}
        class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 outline-none cursor-pointer font-medium"
      >
        <Show when={props.accounts.length > 0} fallback={<option value="">Default Account</option>}>
          <For each={props.accounts}>
            {(acc, i) => (
              <option value={acc.title || ""} selected={props.accountTitle === (acc.title || "")}>
                {acc.title || `Account #${i() + 1}`}
              </option>
            )}
          </For>
        </Show>
      </select>
    </div>
  );
}

interface HostAccountSelectorProps {
  hostname: string;
  accountTitle: string;
  disabled: boolean;
  providers: Array<{ id: string; label: string }>;
  accounts: Array<{ title?: string }>;
  onHostChange: (host: string) => void;
  onAccountChange: (acc: string) => void;
}

export function HostAccountSelector(props: HostAccountSelectorProps): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-800/50 p-3 rounded-xl border border-slate-750">
      <HostSelectField
        hostname={props.hostname}
        disabled={props.disabled}
        providers={props.providers}
        onChange={props.onHostChange}
      />
      <Show
        when={props.hostname !== "all"}
        fallback={
          <div class="space-y-1 flex flex-col justify-end">
            <div class="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 font-medium">
              Uploads to all configured host accounts in parallel
            </div>
          </div>
        }
      >
        <AccountSelectField
          accountTitle={props.accountTitle}
          disabled={props.disabled}
          accounts={props.accounts}
          onChange={props.onAccountChange}
        />
      </Show>
    </div>
  );
}
