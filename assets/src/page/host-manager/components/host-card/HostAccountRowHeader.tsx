import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { getS3ProviderSpec } from "@/lib/providers";
import type { HostAccount } from "@/types/app";
import { getProviderOAuthHref } from "../../helpers";
import {
  oauthFlowSignal,
  openDeleteModal,
  openEditModal,
  startProviderOAuth,
  testConnection,
} from "../../signals";

const OAUTH_HOSTS = new Set(["google_drive", "onedrive", "dropbox", "pcloud"]);

function TestingSpinner(): JSX.Element {
  return (
    <svg class="animate-spin h-3.5 w-3.5 text-amber-400" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
}

function OAuthTokenLink(props: { serviceKey: string; account: HostAccount }): JSX.Element {
  return (
    <a
      href={getProviderOAuthHref(props.serviceKey, props.account, false, oauthFlowSignal.value, {})}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => { e.preventDefault(); void startProviderOAuth(props.serviceKey, props.account); }}
      class="px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-[10px] font-bold transition-colors flex items-center gap-1 cursor-pointer no-underline"
      title="Authorize in Browser (port 53682) & Auto-Capture Fresh Token"
    >
      <span>{Icons.refresh("w-3 h-3")}</span><span>Auto Token</span>
    </a>
  );
}

function TestConnectionButton(props: { serviceKey: string; account: HostAccount; isTesting: boolean }): JSX.Element {
  return (
    <button
      onClick={() => void testConnection(props.serviceKey, props.account)}
      disabled={props.isTesting}
      class="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-amber-400 transition-colors disabled:opacity-50"
      title="Test API Connection"
    >
      <Show when={props.isTesting} fallback={Icons.zap("w-3.5 h-3.5")}><TestingSpinner /></Show>
    </button>
  );
}

function AccountActionButtons(props: { serviceKey: string; account: HostAccount; isTesting: boolean }): JSX.Element {
  return (
    <div class="flex items-center gap-1">
      <Show when={OAUTH_HOSTS.has(props.serviceKey)}>
        <OAuthTokenLink serviceKey={props.serviceKey} account={props.account} />
      </Show>
      <TestConnectionButton serviceKey={props.serviceKey} account={props.account} isTesting={props.isTesting} />
      <button onClick={() => openEditModal(props.serviceKey, props.account)} class="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-indigo-400 transition-colors" title="Edit Account">
        {Icons.edit("w-3.5 h-3.5")}
      </button>
      <button onClick={() => openDeleteModal(props.serviceKey, props.account)} class="p-1.5 rounded-lg hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 transition-colors" title="Delete Account">
        {Icons.trash("w-3.5 h-3.5")}
      </button>
    </div>
  );
}

export function HostAccountRowHeader(props: { serviceKey: string; account: HostAccount; isTesting: boolean }): JSX.Element {
  const s3Spec = () => (props.serviceKey === "s3" ? getS3ProviderSpec(props.account.device_id) : null);
  return (
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-slate-400 flex items-center">{Icons.key("w-3.5 h-3.5")}</span>
        <h3 class="text-sm font-bold text-slate-200 truncate" title={props.account.title}>{props.account.title}</h3>
        <Show when={s3Spec()}>
          {(spec) => <span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/25 shrink-0">{spec().name}</span>}
        </Show>
      </div>
      <AccountActionButtons serviceKey={props.serviceKey} account={props.account} isTesting={props.isTesting} />
    </div>
  );
}
