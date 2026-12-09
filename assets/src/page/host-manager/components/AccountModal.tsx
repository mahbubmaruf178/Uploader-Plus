import { For, Show, createEffect, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  providersSignal,
  providersLoadedSignal,
  fetchProviders,
  getProvider,
} from "@/lib/providers";
import {
  modalOpenSignal,
  editingItemSignal,
  formDataSignal,
  oauthFlowSignal,
  updateFormData,
  updateOAuthFlow,
  closeModal,
  handleSaveHost,
  handleOAuthLinkClick,
  startProviderOAuth,
  stopProviderOAuth,
  handleManualOAuthExchange,
} from "../signals";
import { getProviderOAuthHref, type HostFormState, type OAuthFlowState } from "../helpers";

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

  return (
    <div class="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
      <div class="flex items-center gap-2">
        <span class="text-indigo-400 flex items-center">{Icons.lock("w-4 h-4")}</span>
        <div>
          <h4 class="text-xs font-bold text-slate-200">Browser One-Click Authorization</h4>
          <p class="text-[11px] text-slate-400">
            Opens an OAuth session on <code class="text-indigo-400">http://127.0.0.1:53682/</code> and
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
          <div>http://127.0.0.1:53682/</div>
          <div>http://127.0.0.1:53682</div>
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
          <span>{isPending() ? "Re-open Sign-In" : "Authorize via Browser (127.0.0.1:53682)"}</span>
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
            <span>Waiting for callback on http://127.0.0.1:53682/ ...</span>
          </div>
          <div class="text-slate-400">
            If browser didn&apos;t open:
            <a
              href={props.oauthFlow.localUrl || "http://127.0.0.1:53682/"}
              target="_blank"
              rel="noopener noreferrer"
              class="ml-1 text-emerald-400 hover:underline font-mono break-all"
            >
              {props.oauthFlow.localUrl || "http://127.0.0.1:53682/"}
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
              placeholder="http://127.0.0.1:53682/?state=...&code=..."
              value={props.oauthFlow.manualCode}
              onInput={(e) => updateOAuthFlow({ manualCode: e.currentTarget.value })}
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

export function AccountModal(): JSX.Element {
  createEffect(() => {
    if (modalOpenSignal.value && !providersLoadedSignal.value) {
      void fetchProviders();
    }
  });

  const formData = () => formDataSignal.value;
  const editingItem = () => editingItemSignal.value;
  const oauthFlow = () => oauthFlowSignal.value;
  const currentProvider = () => getProvider(formData().hostname);
  const fields = () => currentProvider()?.fields || [];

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
                onChange={(e) => updateFormData({ hostname: e.currentTarget.value })}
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
                          {f.label}
                        </label>
                        <input
                          type={f.type || "text"}
                          placeholder={f.placeholder || ""}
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
                          required={f.required}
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
                class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition-colors"
              >
                {editingItem() ? "Save Changes" : "Create Account"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Show>
  );
}
