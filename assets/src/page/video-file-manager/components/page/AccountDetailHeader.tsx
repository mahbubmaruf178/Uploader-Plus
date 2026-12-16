import { For, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { getProviderBadge } from "@/lib/providers";
import {
  accountsComputed,
  selectedAccountSignal,
  type CloudAccountEntry,
} from "../../signals";
import { AccountQuotaPill } from "./AccountQuotaPill";

function AccountBadgeTitle(props: { account: CloudAccountEntry; onBack: () => void }): JSX.Element {
  return (
    <div style="display:flex;align-items:center;gap:12px;">
      <button class="fm-back-btn" onClick={() => props.onBack()} title="Back to accounts table list">
        ← Back to Accounts
      </button>
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="display:inline-flex;align-items:center;color:#818cf8;">
          {typeof props.account.emoji === "function"
            ? props.account.emoji("w-4 h-4")
            : props.account.emoji}
        </span>
        <h2 style="font-size:15px;font-weight:800;color:#f8fafc;margin:0;">
          {props.account.title || props.account.label}
        </h2>
        <span
          class={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${getProviderBadge(props.account.hostname).cls}`}
        >
          {props.account.serviceName}
        </span>
      </div>
    </div>
  );
}

function AccountSwitcher(props: { selectedKey: string }): JSX.Element {
  return (
    <>
      <span style="font-size:11px;color:#94a3b8;font-weight:600;">Switch Account:</span>
      <select
        class="fm-account-selector"
        value={props.selectedKey}
        onChange={(e) => {
          const found = accountsComputed.value.find((a) => a.key === e.currentTarget.value);
          if (found) selectedAccountSignal.value = found;
        }}
      >
        <For each={accountsComputed.value}>
          {(a) => (
            <option value={a.key} selected={a.key === props.selectedKey}>
              {a.title || a.label} ({a.serviceName})
            </option>
          )}
        </For>
      </select>
    </>
  );
}

export function AccountDetailHeader(props: {
  account: CloudAccountEntry;
  onBack: () => void;
}): JSX.Element {
  return (
    <div class="fm-detail-header">
      <AccountBadgeTitle account={props.account} onBack={props.onBack} />
      <div style="display:flex;align-items:center;gap:10px;">
        <AccountQuotaPill account={props.account} />
        <A
          href="/compare"
          class="fm-back-btn"
          style="text-decoration:none;border-color:rgba(99,102,241,0.45);color:#c7d2fe;"
          title="Open Dual-Pane Visual Folder Comparison"
        >
          ⇄ Compare Folders
        </A>
        <AccountSwitcher selectedKey={props.account.key} />
      </div>
    </div>
  );
}
