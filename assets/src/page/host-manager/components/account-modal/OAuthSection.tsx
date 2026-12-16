import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  updateOAuthFlow,
  handleOAuthLinkClick,
  startProviderOAuth,
  stopProviderOAuth,
  handleManualOAuthExchange,
} from "../../signals";
import { getProviderOAuthHref, type HostFormState, type OAuthFlowState } from "../../helpers";

export interface OAuthSectionProps {
  hostname: string;
  providerTitle?: string;
  oauthFlow: OAuthFlowState;
  formData: HostFormState;
}

function getOAuthRedirectMeta(hostname: string) {
  const isGoogleDrive = hostname === "google_drive";
  const redirectBase = isGoogleDrive ? "http://127.0.0.1:53682" : "http://localhost:53682";
  return {
    redirectBase,
    redirectUri: `${redirectBase}/`,
    redirectHostPort: isGoogleDrive ? "127.0.0.1:53682" : "localhost:53682",
  };
}

function OAuthSectionHeader(props: { redirectUri: string }): JSX.Element {
  return (
    <div class="flex items-center gap-2">
      <span class="text-indigo-400 flex items-center">{Icons.lock("w-4 h-4")}</span>
      <div>
        <h4 class="text-xs font-bold text-slate-200">Browser One-Click Authorization</h4>
        <p class="text-[11px] text-slate-400">
          Opens an OAuth session on <code class="text-indigo-400">{props.redirectUri}</code> and
          captures your token automatically.
        </p>
      </div>
    </div>
  );
}

function OAuthRedirectNotice(props: {
  providerTitle?: string;
  redirectUri: string;
  redirectBase: string;
}): JSX.Element {
  return (
    <div class="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-slate-300 space-y-1">
      <div class="font-bold text-amber-300 flex items-center gap-1.5">
        <span>{Icons.alert("w-3.5 h-3.5 text-amber-400")}</span>
        <span>{props.providerTitle || "Cloud Console"} — Authorized redirect URIs</span>
      </div>
      <p class="text-slate-400 text-[10px]">
        Add both lines below to Authorized redirect URIs to prevent <code>redirect_uri_mismatch</code>:
      </p>
      <div class="font-mono text-emerald-400 text-[10.5px] bg-slate-950/70 p-1.5 rounded select-all border border-slate-800 leading-relaxed">
        <div>{props.redirectUri}</div>
        <div>{props.redirectBase}</div>
      </div>
    </div>
  );
}

function OAuthAuthorizeLink(props: {
  hostname: string;
  isPending: boolean;
  redirectHostPort: string;
  oauthFlow: OAuthFlowState;
  formData: HostFormState;
}): JSX.Element {
  return (
    <a
      href={getProviderOAuthHref(props.hostname, null, false, props.oauthFlow, props.formData)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        if (!props.isPending) {
          e.preventDefault();
          void startProviderOAuth(props.hostname, null);
        } else {
          handleOAuthLinkClick(props.hostname, null);
        }
      }}
      class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 cursor-pointer no-underline"
    >
      <span>{Icons.globe("w-3.5 h-3.5")}</span>
      <span>{props.isPending ? "Re-open Sign-In" : `Authorize via Browser (${props.redirectHostPort})`}</span>
    </a>
  );
}

function OAuthActionButtons(props: {
  hostname: string;
  isPending: boolean;
  redirectHostPort: string;
  oauthFlow: OAuthFlowState;
  formData: HostFormState;
}): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-2">
      <OAuthAuthorizeLink
        hostname={props.hostname} isPending={props.isPending}
        redirectHostPort={props.redirectHostPort} oauthFlow={props.oauthFlow} formData={props.formData}
      />
      <Show when={props.isPending}>
        <button type="button" onClick={() => void stopProviderOAuth(props.hostname)} class="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold border border-slate-700">
          Cancel Listener
        </button>
      </Show>
      <button type="button" onClick={() => updateOAuthFlow({ showManual: !props.oauthFlow.showManual })} class="text-[11px] text-slate-400 hover:text-slate-200 underline ml-auto">
        {props.oauthFlow.showManual ? "Hide manual URL paste" : "Paste redirect URL manually"}
      </button>
    </div>
  );
}

function OAuthPendingNotice(props: { redirectUri: string; localUrl?: string }): JSX.Element {
  const link = () => props.localUrl || props.redirectUri;
  return (
    <div class="p-2.5 rounded-lg bg-slate-950/80 border border-emerald-500/30 text-[11px] text-slate-300 space-y-1">
      <div class="flex items-center gap-2 text-emerald-400 font-semibold">
        <span class="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
        <span>Waiting for callback on {props.redirectUri} ...</span>
      </div>
      <div class="text-slate-400">
        If browser didn&apos;t open:
        <a href={link()} target="_blank" rel="noopener noreferrer" class="ml-1 text-emerald-400 hover:underline font-mono break-all">
          {link()}
        </a>
      </div>
    </div>
  );
}

function OAuthCompletedNotice(props: { userEmail?: string }): JSX.Element {
  return (
    <div class="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-semibold flex items-center gap-1.5">
      <span class="text-emerald-400">{Icons.check("w-3.5 h-3.5")}</span>
      <span>Fresh Token captured{props.userEmail ? ` for ${props.userEmail}` : ""}!</span>
    </div>
  );
}

function OAuthManualExchange(props: { hostname: string; redirectUri: string; manualCode: string }): JSX.Element {
  const handleKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    void handleManualOAuthExchange(props.hostname);
  };
  return (
    <div class="pt-2 border-t border-slate-800/80 space-y-1.5">
      <label class="block text-[10px] font-bold text-slate-400 uppercase">Paste Redirect URL or Auth Code</label>
      <div class="flex gap-1.5">
        <input
          type="text"
          placeholder={`${props.redirectUri}?state=...&code=...`}
          value={props.manualCode}
          onInput={(e) => updateOAuthFlow({ manualCode: e.currentTarget.value })}
          onKeyDown={handleKey}
          class="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-xs font-mono focus:border-emerald-500 outline-none"
        />
        <button
          type="button"
          onClick={() => void handleManualOAuthExchange(props.hostname)}
          class="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-bold"
        >
          Exchange
        </button>
      </div>
    </div>
  );
}

export function OAuthSection(props: OAuthSectionProps): JSX.Element {
  const isPending = () => props.oauthFlow.status === "pending" && props.oauthFlow.provider === props.hostname;
  const isCompleted = () => props.oauthFlow.status === "completed" && props.oauthFlow.provider === props.hostname;
  const meta = () => getOAuthRedirectMeta(props.hostname);
  return (
    <div class="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
      <OAuthSectionHeader redirectUri={meta().redirectUri} />
      <OAuthRedirectNotice providerTitle={props.providerTitle} redirectUri={meta().redirectUri} redirectBase={meta().redirectBase} />
      <OAuthActionButtons
        hostname={props.hostname} isPending={isPending()}
        redirectHostPort={meta().redirectHostPort} oauthFlow={props.oauthFlow} formData={props.formData}
      />
      <Show when={isPending()}>
        <OAuthPendingNotice redirectUri={meta().redirectUri} localUrl={props.oauthFlow.localUrl} />
      </Show>
      <Show when={isCompleted()}>
        <OAuthCompletedNotice userEmail={props.oauthFlow.userEmail} />
      </Show>
      <Show when={props.oauthFlow.showManual}>
        <OAuthManualExchange hostname={props.hostname} redirectUri={meta().redirectUri} manualCode={props.oauthFlow.manualCode} />
      </Show>
    </div>
  );
}
