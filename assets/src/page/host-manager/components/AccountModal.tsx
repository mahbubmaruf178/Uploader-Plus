import { For, Show, createEffect, createMemo, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  providersSignal,
  s3ProvidersSignal,
  providersLoadedSignal,
  fetchProviders,
  getProvider,
  getS3ProviderSpec,
  type ProviderFieldSpec,
} from "@/lib/providers";
import {
  modalOpenSignal,
  editingItemSignal,
  formDataSignal,
  isSavingSignal,
  oauthFlowSignal,
  telegramAuthSignal,
  updateFormData,
  updateOAuthFlow,
  resetOAuthFlow,
  updateTelegramAuth,
  resetTelegramAuthFlow,
  closeModal,
  handleSaveHost,
  handleOAuthLinkClick,
  startProviderOAuth,
  stopProviderOAuth,
  handleManualOAuthExchange,
  handleTelegramSendCode,
  handleTelegramVerifyCode,
  handleTelegramVerify2FA,
  handleTelegramLoadChats,
  handleTelegramLogout,
} from "../signals";
import {
  EMPTY_FORM,
  getProviderOAuthHref,
  type HostFormState,
  type OAuthFlowState,
} from "../helpers";

function OAuthBox(props: {
  hostname: string;
  providerTitle?: string;
  oauthFlow: OAuthFlowState;
  formData: HostFormState;
}): JSX.Element {
  const isPending = () =>
    props.oauthFlow.status === "pending" && props.oauthFlow.provider === props.hostname;
  const isCompleted = () =>
    props.oauthFlow.status === "completed" && props.oauthFlow.provider === props.hostname;
  const isGoogleDrive = () => props.hostname === "google_drive";
  const redirectBase = () =>
    isGoogleDrive() ? "http://127.0.0.1:53682" : "http://localhost:53682";
  const redirectUri = () => `${redirectBase()}/`;
  const redirectHostPort = () => (isGoogleDrive() ? "127.0.0.1:53682" : "localhost:53682");

  return (
    <div class="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
      <div class="flex items-center gap-2">
        <span class="text-indigo-400 flex items-center">{Icons.lock("w-4 h-4")}</span>
        <div>
          <h4 class="text-xs font-bold text-slate-200">Browser One-Click Authorization</h4>
          <p class="text-[11px] text-slate-400">
            Opens an OAuth session on <code class="text-indigo-400">{redirectUri()}</code> and
            captures your token automatically.
          </p>
        </div>
      </div>

      <div class="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-slate-300 space-y-1">
        <div class="font-bold text-amber-300 flex items-center gap-1.5">
          <span>{Icons.alert("w-3.5 h-3.5 text-amber-400")}</span>
          <span>{props.providerTitle || "Cloud Console"} — Authorized redirect URIs</span>
        </div>
        <p class="text-slate-400 text-[10px]">
          Add both lines below to Authorized redirect URIs to prevent <code>redirect_uri_mismatch</code>:
        </p>
        <div class="font-mono text-emerald-400 text-[10.5px] bg-slate-950/70 p-1.5 rounded select-all border border-slate-800 leading-relaxed">
          <div>{redirectUri()}</div>
          <div>{redirectBase()}</div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <a
          href={getProviderOAuthHref(props.hostname, null, false, props.oauthFlow, props.formData)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (!isPending()) {
              e.preventDefault();
              void startProviderOAuth(props.hostname, null);
            } else {
              handleOAuthLinkClick(props.hostname, null);
            }
          }}
          class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 cursor-pointer no-underline"
        >
          <span>{Icons.globe("w-3.5 h-3.5")}</span>
          <span>{isPending() ? "Re-open Sign-In" : `Authorize via Browser (${redirectHostPort()})`}</span>
        </a>

        <Show when={isPending()}>
          <button
            type="button"
            onClick={() => void stopProviderOAuth(props.hostname)}
            class="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold border border-slate-700"
          >
            Cancel Listener
          </button>
        </Show>

        <button
          type="button"
          onClick={() => updateOAuthFlow({ showManual: !props.oauthFlow.showManual })}
          class="text-[11px] text-slate-400 hover:text-slate-200 underline ml-auto"
        >
          {props.oauthFlow.showManual ? "Hide manual URL paste" : "Paste redirect URL manually"}
        </button>
      </div>

      <Show when={isPending()}>
        <div class="p-2.5 rounded-lg bg-slate-950/80 border border-emerald-500/30 text-[11px] text-slate-300 space-y-1">
          <div class="flex items-center gap-2 text-emerald-400 font-semibold">
            <span class="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            <span>Waiting for callback on {redirectUri()} ...</span>
          </div>
          <div class="text-slate-400">
            If browser didn&apos;t open:
            <a
              href={props.oauthFlow.localUrl || redirectUri()}
              target="_blank"
              rel="noopener noreferrer"
              class="ml-1 text-emerald-400 hover:underline font-mono break-all"
            >
              {props.oauthFlow.localUrl || redirectUri()}
            </a>
          </div>
        </div>
      </Show>

      <Show when={isCompleted()}>
        <div class="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-semibold flex items-center gap-1.5">
          <span class="text-emerald-400">{Icons.check("w-3.5 h-3.5")}</span>
          <span>
            Fresh Token captured{props.oauthFlow.userEmail ? ` for ${props.oauthFlow.userEmail}` : ""}!
          </span>
        </div>
      </Show>

      <Show when={props.oauthFlow.showManual}>
        <div class="pt-2 border-t border-slate-800/80 space-y-1.5">
          <label class="block text-[10px] font-bold text-slate-400 uppercase">
            Paste Redirect URL or Auth Code
          </label>
          <div class="flex gap-1.5">
            <input
              type="text"
              placeholder={`${redirectUri()}?state=...&code=...`}
              value={props.oauthFlow.manualCode}
              onInput={(e) => updateOAuthFlow({ manualCode: e.currentTarget.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleManualOAuthExchange(props.hostname);
                }
              }}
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
      </Show>
    </div>
  );
}

function TelegramAuthBox(): JSX.Element {
  const tg = () => telegramAuthSignal.value;
  const form = () => formDataSignal.value;

  const userDisplay = () => {
    const u = tg().user;
    if (!u) return "Authenticated session";
    const name = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
    const handle = u.username ? `@${u.username}` : "";
    return [name, handle].filter(Boolean).join(" ") || u.phone || `ID ${u.id}`;
  };

  const fileLimitLabel = () => {
    const u = tg().user;
    if (!u) return "2 GB / 4 GB limit";
    return u.is_premium ? "Telegram Premium · 4 GB/file" : "Standard · 2 GB/file";
  };

  return (
    <div class="p-3.5 rounded-xl bg-slate-900/90 border border-sky-500/25 space-y-3">
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-sky-400 flex items-center">{Icons.telegram("w-4 h-4")}</span>
          <div>
            <h4 class="text-xs font-bold text-slate-100">Telegram MTProto Sign-In</h4>
            <p class="text-[11px] text-slate-400">
              Create an app at{" "}
              <a
                href="https://my.telegram.org/apps"
                target="_blank"
                rel="noopener noreferrer"
                class="text-sky-400 hover:underline font-medium"
              >
                my.telegram.org
              </a>
              , enter API ID, API Hash & Phone above, then sign in below.
            </p>
          </div>
        </div>
      </div>

      <Show when={tg().checkingStatus}>
        <div class="text-[11px] text-slate-400">Checking saved Telegram session...</div>
      </Show>

      <Show when={tg().error}>
        <div class="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 leading-relaxed break-words">
          {tg().error}
        </div>
      </Show>

      {/* Step 1: Send Verification Code */}
      <Show when={tg().stage === "idle" || tg().stage === "sending" || tg().stage === "error"}>
        <div class="flex items-center gap-2">
          <button
            type="button"
            disabled={tg().stage === "sending"}
            onClick={() => void handleTelegramSendCode()}
            class="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <span>{Icons.telegram("w-3.5 h-3.5")}</span>
            <span>{tg().stage === "sending" ? "Sending Code..." : "Send Verification Code"}</span>
          </button>
        </div>
      </Show>

      {/* Step 2: Enter OTP Code */}
      <Show when={tg().stage === "code_sent" || (tg().stage === "verifying" && !tg().password)}>
        <div class="space-y-2 pt-1 border-t border-slate-800/80">
          <div class="text-[11px] text-sky-300">
            Code sent via <span class="font-semibold">{tg().deliveryType || "Telegram"}</span>. Enter
            the 5-digit login code:
          </div>
          <div class="flex gap-2">
            <input
              type="text"
              placeholder="e.g. 12345"
              value={tg().code}
              onInput={(e) => updateTelegramAuth({ code: e.currentTarget.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (tg().stage !== "verifying") {
                    void handleTelegramVerifyCode();
                  }
                }
              }}
              class="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs font-mono tracking-widest focus:border-sky-500 outline-none"
            />
            <button
              type="button"
              disabled={tg().stage === "verifying"}
              onClick={() => void handleTelegramVerifyCode()}
              class="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold transition-colors"
            >
              {tg().stage === "verifying" ? "Verifying..." : "Verify Code"}
            </button>
            <button
              type="button"
              onClick={() => resetTelegramAuthFlow()}
              class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        </div>
      </Show>

      {/* Step 3: Optional Two-Step Verification (2FA Cloud Password) */}
      <Show when={tg().stage === "2fa_required" || (tg().stage === "verifying" && !!tg().password)}>
        <div class="space-y-2 pt-1 border-t border-slate-800/80">
          <div class="text-[11px] text-amber-300">
            Two-Step Verification (2FA) is enabled on this Telegram account.
            <Show when={tg().passwordHint}>
              <span class="text-slate-400"> Hint: </span>
              <span class="font-mono text-amber-200">{tg().passwordHint}</span>
            </Show>
          </div>
          <div class="flex gap-2">
            <input
              type="password"
              placeholder="Enter Telegram Cloud Password"
              value={tg().password}
              onInput={(e) => updateTelegramAuth({ password: e.currentTarget.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (tg().stage !== "verifying") {
                    void handleTelegramVerify2FA();
                  }
                }
              }}
              class="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs focus:border-sky-500 outline-none"
            />
            <button
              type="button"
              disabled={tg().stage === "verifying"}
              onClick={() => void handleTelegramVerify2FA()}
              class="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold transition-colors"
            >
              {tg().stage === "verifying" ? "Checking..." : "Verify 2FA"}
            </button>
            <button
              type="button"
              onClick={() => resetTelegramAuthFlow()}
              class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        </div>
      </Show>

      {/* Step 4: Signed In + Storage Chat/Channel Picker */}
      <Show when={tg().stage === "authorized"}>
        <div class="space-y-2.5 pt-1 border-t border-slate-800/80">
          <div class="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-emerald-400 shrink-0">{Icons.check("w-3.5 h-3.5")}</span>
              <div class="min-w-0">
                <div class="text-xs font-semibold text-emerald-300 truncate">{userDisplay()}</div>
                <div class="text-[10px] text-emerald-400/80">{fileLimitLabel()}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleTelegramLogout()}
              class="px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] font-semibold shrink-0"
            >
              Sign Out
            </button>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Pick Storage Chat / Private Channel
              </label>
              <button
                type="button"
                disabled={tg().loadingChats}
                onClick={() => void handleTelegramLoadChats()}
                class="text-[11px] text-sky-400 hover:text-sky-300 font-semibold disabled:opacity-60"
              >
                {tg().loadingChats ? "Loading chats..." : "Load My Chats"}
              </button>
            </div>
            <Show when={tg().chats.length > 0}>
              <select
                value={form().root_folder_id || "me"}
                onChange={(e) => updateFormData({ root_folder_id: e.currentTarget.value })}
                class="w-full py-1.5 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:border-sky-500 outline-none"
              >
                <For each={tg().chats}>
                  {(chat) => (
                    <option value={chat.id}>
                      {chat.title} ({chat.type === "saved" ? "me" : chat.id})
                    </option>
                  )}
                </For>
              </select>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
}

export function AccountModal(): JSX.Element {
  const [s3Search, setS3Search] = createSignal("");

  createEffect(() => {
    if (modalOpenSignal.value && !providersLoadedSignal.value) {
      void fetchProviders();
    }
    if (!modalOpenSignal.value) {
      setS3Search("");
    }
  });

  const formData = () => formDataSignal.value;
  const editingItem = () => editingItemSignal.value;
  const oauthFlow = () => oauthFlowSignal.value;
  const currentProvider = () => getProvider(formData().hostname);
  const fields = () => currentProvider()?.fields || [];
  const isS3 = () => formData().hostname === "s3";
  const selectedS3 = createMemo(() => getS3ProviderSpec(formData().device_id || "aws"));

  const filteredS3Providers = createMemo(() => {
    const q = s3Search().trim().toLowerCase();
    const list = s3ProvidersSignal.value;
    if (!q) return list;
    const matched = list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
    );
    const active = selectedS3();
    if (!matched.some((p) => p.id === active.id)) {
      return [active, ...matched];
    }
    return matched;
  });

  const handleSelectS3Provider = (nextProviderId: string) => {
    const prevSpec = selectedS3();
    const nextSpec = getS3ProviderSpec(nextProviderId);
    const currentHost = String(formData().host || "").trim();
    const shouldAutofillHost =
      !currentHost ||
      (prevSpec.default_endpoint && currentHost === prevSpec.default_endpoint);
    updateFormData({
      device_id: nextSpec.id,
      ...(shouldAutofillHost
        ? { host: nextSpec.id === "aws" ? "" : nextSpec.default_endpoint || "" }
        : {}),
    });
  };

  const resolveFieldLabel = (f: ProviderFieldSpec): string => {
    if (!isS3()) return f.label;
    const spec = selectedS3();
    if (f.key === "host") {
      return spec.endpoint_required
        ? "Endpoint URL *"
        : "Endpoint URL (Optional for Amazon S3)";
    }
    if (f.key === "two_fa") {
      return spec.location_constraint_required
        ? "Location Constraint *"
        : "Location Constraint / Region (Optional)";
    }
    if (f.key === "api_key" || f.key === "pass") {
      return `${f.label} *`;
    }
    return f.label;
  };

  const resolveFieldPlaceholder = (f: ProviderFieldSpec): string => {
    if (!isS3()) return f.placeholder || "";
    const spec = selectedS3();
    if (f.key === "host") return spec.endpoint_placeholder || f.placeholder || "";
    if (f.key === "two_fa") return spec.location_placeholder || f.placeholder || "";
    return f.placeholder || "";
  };

  const resolveFieldRequired = (f: ProviderFieldSpec): boolean => {
    if (!isS3()) return !!f.required;
    const spec = selectedS3();
    if (f.key === "host") return spec.endpoint_required;
    if (f.key === "two_fa") return spec.location_constraint_required;
    return !!f.required;
  };

  return (
    <Show when={modalOpenSignal.value}>
      <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
        <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto scrollbar-thin">
          <div class="flex items-center justify-between pb-3 border-b border-slate-800">
            <h3 class="text-lg font-bold text-white">
              {editingItem() ? "Edit Host Account" : "Add Host Account"}
            </h3>
            <button
              onClick={() => closeModal()}
              class="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              {Icons.close("w-4 h-4")}
            </button>
          </div>

          <form onSubmit={handleSaveHost} class="space-y-4">
            {/* Host Provider Select */}
            <div>
              <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                Host Provider
              </label>
              <select
                value={formData().hostname}
                disabled={!!editingItem()}
                onChange={(e) => {
                  const nextHost = e.currentTarget.value;
                  resetTelegramAuthFlow();
                  resetOAuthFlow(nextHost);
                  if (!editingItem()) {
                    formDataSignal.value = {
                      ...EMPTY_FORM,
                      hostname: nextHost,
                      device_id: nextHost === "s3" ? "aws" : "",
                      title: formData().title || "",
                    };
                  } else {
                    updateFormData({ hostname: nextHost });
                  }
                }}
                class="w-full py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:border-indigo-500 outline-none"
              >
                <For each={providersSignal.value}>
                  {(prov) => (
                    <option value={prov.id} selected={formData().hostname === prov.id}>
                      {prov.option_label || prov.display_name}
                    </option>
                  )}
                </For>
              </select>
            </div>

            {/* Account Title */}
            <div>
              <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                Account Title
              </label>
              <input
                type="text"
                placeholder="e.g. Primary Cloud Account"
                value={formData().title || ""}
                onInput={(e) => updateFormData({ title: e.currentTarget.value })}
                class="w-full py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:border-indigo-500 outline-none"
                required
              />
            </div>

            {/* 33-Provider S3 Compatibility Picker */}
            <Show when={isS3()}>
              <div class="p-3.5 rounded-xl bg-slate-900/90 border border-amber-500/25 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <label class="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    S3 Provider ({s3ProvidersSignal.value.length} Supported)
                  </label>
                  <input
                    type="text"
                    value={s3Search()}
                    onInput={(e) => setS3Search(e.currentTarget.value)}
                    placeholder="Filter provider..."
                    class="w-36 py-1 px-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-[11px] focus:border-amber-500 outline-none"
                  />
                </div>
                <select
                  value={selectedS3().id}
                  onChange={(e) => handleSelectS3Provider(e.currentTarget.value)}
                  class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs font-medium focus:border-amber-500 outline-none"
                >
                  <For each={filteredS3Providers()}>
                    {(sp) => (
                      <option value={sp.id} selected={selectedS3().id === sp.id}>
                        {sp.name}
                        {sp.location_constraint_required
                          ? " (Endpoint + Location Required)"
                          : !sp.endpoint_required
                            ? " (Endpoint Optional)"
                            : ""}
                      </option>
                    )}
                  </For>
                </select>
                <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span class="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold">
                    Access Key ID ✓
                  </span>
                  <span class="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold">
                    Secret Access Key ✓
                  </span>
                  <span
                    class={`px-2 py-0.5 rounded-md border font-semibold ${
                      selectedS3().endpoint_required
                        ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                        : "bg-slate-800/70 border-slate-700 text-slate-400"
                    }`}
                  >
                    Endpoint {selectedS3().endpoint_required ? "✓ Required" : "(Optional)"}
                  </span>
                  <span
                    class={`px-2 py-0.5 rounded-md border font-semibold ${
                      selectedS3().location_constraint_required
                        ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                        : "bg-slate-800/70 border-slate-700 text-slate-400"
                    }`}
                  >
                    Location Constraint{" "}
                    {selectedS3().location_constraint_required ? "✓ Required" : "(Optional)"}
                  </span>
                </div>
              </div>
            </Show>

            {/* OAuth Block if provider supports it */}
            <Show when={currentProvider()?.has_oauth}>
              <OAuthBox
                hostname={formData().hostname}
                providerTitle={currentProvider()?.oauth_title}
                oauthFlow={oauthFlow()}
                formData={formData()}
              />
            </Show>

            {/* Dynamic Schema-Driven Form Fields */}
            <div class="space-y-3">
              <For each={fields()}>
                {(f) => (
                  <Show
                    when={f.type === "checkbox"}
                    fallback={
                      <div
                        class={
                          f.col === "host"
                            ? "w-2/3 inline-block pr-1"
                            : f.col === "port"
                            ? "w-1/3 inline-block pl-1"
                            : "block"
                        }
                      >
                        <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                          {resolveFieldLabel(f)}
                        </label>
                        <input
                          type={f.type || "text"}
                          placeholder={resolveFieldPlaceholder(f)}
                          value={
                            formData()[f.key] !== undefined && formData()[f.key] !== null
                              ? formData()[f.key]
                              : ""
                          }
                          onInput={(e) =>
                            updateFormData({
                              [f.key]:
                                f.type === "number"
                                  ? parseInt(e.currentTarget.value, 10) || 0
                                  : e.currentTarget.value,
                            })
                          }
                          class={`w-full py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs ${
                            f.mono ? "font-mono" : ""
                          } focus:border-indigo-500 outline-none`}
                          required={resolveFieldRequired(f)}
                        />
                      </div>
                    }
                  >
                    <div class="flex items-center gap-2 pt-1">
                      <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={!!formData()[f.key]}
                          onChange={(e) => updateFormData({ [f.key]: e.currentTarget.checked })}
                          class="rounded border-slate-700 bg-slate-800 text-indigo-500 focus:ring-0"
                        />
                        <span>{f.label}</span>
                      </label>
                    </div>
                  </Show>
                )}
              </For>
            </div>

            {/* Interactive Telegram MTProto Auth Flow */}
            <Show when={formData().hostname === "telegram"}>
              <TelegramAuthBox />
            </Show>

            {/* Form Buttons */}
            <div class="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => closeModal()}
                class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSavingSignal.value}
                class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md transition-colors cursor-pointer"
              >
                {isSavingSignal.value
                  ? "Saving..."
                  : editingItem()
                    ? "Save Changes"
                    : "Create Account"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Show>
  );
}
