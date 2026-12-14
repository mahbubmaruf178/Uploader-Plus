import { For, Show, createMemo, type JSX } from "solid-js";
import { Icons, getHostIcon } from "@/components/Icons";
import { getS3ProviderSpec } from "@/lib/providers";
import {
  visibleKeysSignal,
  testingItemsSignal,
  searchQuerySignal,
  oauthFlowSignal,
  quotasSignal,
  quotasLoadingSignal,
  fetchHostQuotas,
  toggleVisibility,
  testConnection,
  openEditModal,
  openDeleteModal,
  openAddModal,
  startProviderOAuth,
  type HostServiceItem,
} from "../signals";
import { getProviderOAuthHref } from "../helpers";

const formatQuotaBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx >= 3 ? 2 : 1)} ${units[idx]}`;
};

export interface HostCardProps {
  service: HostServiceItem;
}

export function HostCard(props: HostCardProps): JSX.Element {
  const filteredUploads = createMemo(() => {
    const query = searchQuerySignal.value.trim().toLowerCase();
    const list = props.service.upload || [];
    if (!query) return list;
    const providerMatched =
      props.service.name.toLowerCase().includes(query) ||
      props.service.key.toLowerCase().includes(query) ||
      (props.service.s3ProviderId || "").toLowerCase().includes(query) ||
      (props.service.upload_url || "").toLowerCase().includes(query);
    if (providerMatched) return list;
    return list.filter((u) => {
      if ((u.title || "").toLowerCase().includes(query)) return true;
      if (props.service.key === "s3") {
        const sp = getS3ProviderSpec(u.device_id);
        if (sp.name.toLowerCase().includes(query) || sp.id.toLowerCase().includes(query)) {
          return true;
        }
        if ((u.host || "").toLowerCase().includes(query)) return true;
      }
      return false;
    });
  });

  const serviceBadgeColor = () =>
    props.service.badge || "bg-cyan-500/10 text-cyan-400 border-cyan-500/20";

  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
      {/* Provider Header */}
      <div class="p-5 bg-slate-900/60 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <div class="h-10 w-10 rounded-xl bg-slate-800 border border-slate-700/60 flex items-center justify-center text-slate-300">
            {typeof props.service.icon === "function"
              ? props.service.icon("w-5 h-5")
              : getHostIcon(props.service.key, "w-5 h-5")}
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h2 class="text-lg font-bold text-white">{props.service.name}</h2>
              <span
                class={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border ${serviceBadgeColor()}`}
              >
                {props.service.badgeLabel || props.service.key}
              </span>
            </div>
            <p class="text-xs font-mono text-slate-500 mt-0.5 truncate max-w-[300px]" title={props.service.upload_url}>
              {props.service.upload_url}
            </p>
          </div>
        </div>

        <button
          onClick={() => openAddModal(props.service.key, props.service.s3ProviderId)}
          class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-all flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
        >
          <span>+ Add {props.service.name} Key</span>
        </button>
      </div>

      {/* Account List Grid */}
      <div class="p-5">
        <Show
          when={filteredUploads().length > 0}
          fallback={
            <div class="py-8 text-center border border-dashed border-slate-800 rounded-xl bg-slate-950/20">
              <p class="text-xs text-slate-500">No accounts configured for {props.service.name}</p>
              <button
                onClick={() => openAddModal(props.service.key, props.service.s3ProviderId)}
                class="mt-2 text-xs font-bold text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
              >
                + Add your first {props.service.name} account
              </button>
            </div>
          }
        >
          <div class="grid grid-cols-1 gap-4">
            <For each={filteredUploads()}>
              {(account) => {
                const itemKey = () => `${props.service.key}-${account.title}`;
                const isVisible = () => !!visibleKeysSignal.value[itemKey()];
                const isTesting = () => !!testingItemsSignal.value[itemKey()];
                const quota = () => quotasSignal.value[itemKey()];
                const isOAuthHost = () =>
                  props.service.key === "google_drive" ||
                  props.service.key === "onedrive" ||
                  props.service.key === "dropbox" ||
                  props.service.key === "pcloud";

                const isS3Family = () =>
                  props.service.key === "s3" ||
                  props.service.key === "cloudflare_r2" ||
                  props.service.key === "storj";
                const s3Spec = () =>
                  props.service.key === "s3" ? getS3ProviderSpec(account.device_id) : null;

                return (
                  <div class="p-4 rounded-xl bg-slate-950/60 border border-slate-850 hover:border-slate-750 transition-all flex flex-col justify-between space-y-4">
                    {/* Account Title & Header */}
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="text-slate-400 flex items-center">
                          {Icons.key("w-3.5 h-3.5")}
                        </span>
                        <h3 class="text-sm font-bold text-slate-200 truncate" title={account.title}>
                          {account.title}
                        </h3>
                        <Show when={s3Spec()}>
                          {(spec) => (
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/25 shrink-0">
                              {spec().name}
                            </span>
                          )}
                        </Show>
                      </div>

                      <div class="flex items-center gap-1">
                        <Show when={isOAuthHost()}>
                          <a
                            href={getProviderOAuthHref(
                              props.service.key,
                              account,
                              false,
                              oauthFlowSignal.value,
                              {}
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              e.preventDefault();
                              void startProviderOAuth(props.service.key, account);
                            }}
                            class="px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-[10px] font-bold transition-colors flex items-center gap-1 cursor-pointer no-underline"
                            title="Authorize in Browser (port 53682) & Auto-Capture Fresh Token"
                          >
                            <span>{Icons.refresh("w-3 h-3")}</span>
                            <span>Auto Token</span>
                          </a>
                        </Show>
                        <button
                          onClick={() => void testConnection(props.service.key, account)}
                          disabled={isTesting()}
                          class="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-amber-400 transition-colors disabled:opacity-50"
                          title="Test API Connection"
                        >
                          <Show when={isTesting()} fallback={Icons.zap("w-3.5 h-3.5")}>
                            <svg
                              class="animate-spin h-3.5 w-3.5 text-amber-400"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                class="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                stroke-width="4"
                              />
                              <path
                                class="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              />
                            </svg>
                          </Show>
                        </button>
                        <button
                          onClick={() => openEditModal(props.service.key, account)}
                          class="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-indigo-400 transition-colors"
                          title="Edit Account"
                        >
                          {Icons.edit("w-3.5 h-3.5")}
                        </button>
                        <button
                          onClick={() => openDeleteModal(props.service.key, account)}
                          class="p-1.5 rounded-lg hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 transition-colors"
                          title="Delete Account"
                        >
                          {Icons.trash("w-3.5 h-3.5")}
                        </button>
                      </div>
                    </div>

                    {/* Credentials Details */}
                    <div class="space-y-2 bg-slate-900/60 p-3 rounded-lg border border-slate-800 text-xs font-mono">
                      <Show when={account.host}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">
                            {isS3Family() ? "Endpoint:" : "Host:"}
                          </span>
                          <span class="text-slate-300 truncate max-w-[200px]" title={account.host}>
                            {account.host}
                          </span>
                        </div>
                      </Show>

                      <Show when={account.api_key && String(account.api_key).trim().length > 0}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">
                            {isS3Family() ? "Access Key:" : "API Key:"}
                          </span>
                          <div class="flex items-center gap-1.5 overflow-hidden">
                            <span class="text-slate-300 truncate max-w-[160px]">
                              {isVisible()
                                ? account.api_key
                                : "•".repeat(Math.min((account.api_key || "").length || 16, 20))}
                            </span>
                            <button
                              onClick={() => toggleVisibility(itemKey())}
                              class="text-slate-500 hover:text-slate-300 transition-colors p-0.5"
                              title={isVisible() ? "Hide Key" : "Show Key"}
                            >
                              {isVisible()
                                ? Icons.eyeOff("w-3.5 h-3.5")
                                : Icons.eye("w-3.5 h-3.5")}
                            </button>
                          </div>
                        </div>
                      </Show>

                      <Show when={account.email}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">Email:</span>
                          <span class="text-slate-300 truncate max-w-[180px]">{account.email}</span>
                        </div>
                      </Show>

                      <Show when={account.username}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">User:</span>
                          <span class="text-slate-300 truncate max-w-[180px]">{account.username}</span>
                        </div>
                      </Show>

                      <Show when={account.pass}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">
                            {isS3Family() ? "Secret Key:" : "Pass:"}
                          </span>
                          <div class="flex items-center gap-1.5 overflow-hidden">
                            <span class="text-slate-300 truncate max-w-[160px]">
                              {isVisible()
                                ? account.pass
                                : "•".repeat(Math.min((account.pass || "").length || 12, 16))}
                            </span>
                            <button
                              onClick={() => toggleVisibility(itemKey())}
                              class="text-slate-500 hover:text-slate-300 transition-colors p-0.5"
                              title={isVisible() ? "Hide Pass" : "Show Pass"}
                            >
                              {isVisible()
                                ? Icons.eyeOff("w-3.5 h-3.5")
                                : Icons.eye("w-3.5 h-3.5")}
                            </button>
                          </div>
                        </div>
                      </Show>

                      <Show when={account.refresh_token}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">
                            Refresh Token:
                          </span>
                          <div class="flex items-center gap-1.5 overflow-hidden">
                            <span class="text-slate-300 truncate max-w-[160px]">
                              {isVisible() ? account.refresh_token : "•".repeat(16)}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleVisibility(itemKey())}
                              class="text-slate-500 hover:text-slate-300 transition-colors p-0.5 cursor-pointer"
                              title={isVisible() ? "Hide Refresh Token" : "Show Refresh Token"}
                            >
                              {isVisible()
                                ? Icons.eyeOff("w-3.5 h-3.5")
                                : Icons.eye("w-3.5 h-3.5")}
                            </button>
                          </div>
                        </div>
                      </Show>

                      <Show when={account.cookie}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">Cookie:</span>
                          <div class="flex items-center gap-1.5 overflow-hidden">
                            <span class="text-slate-300 truncate max-w-[160px]">
                              {isVisible() ? account.cookie : "•".repeat(16)}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleVisibility(itemKey())}
                              class="text-slate-500 hover:text-slate-300 transition-colors p-0.5 cursor-pointer"
                              title={isVisible() ? "Hide Cookie" : "Show Cookie"}
                            >
                              {isVisible()
                                ? Icons.eyeOff("w-3.5 h-3.5")
                                : Icons.eye("w-3.5 h-3.5")}
                            </button>
                          </div>
                        </div>
                      </Show>

                      <Show when={account.share_id}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">Share ID:</span>
                          <span class="text-slate-300 truncate max-w-[180px]">{account.share_id}</span>
                        </div>
                      </Show>

                      <Show when={props.service.key === "s3" && account.two_fa}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">
                            Location / Region:
                          </span>
                          <span class="text-slate-300 truncate max-w-[180px]">{account.two_fa}</span>
                        </div>
                      </Show>

                      <Show when={account.root_folder_id}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-slate-500 text-[10px] uppercase font-bold">
                            {isS3Family() ? "Bucket / Prefix:" : "Root Folder:"}
                          </span>
                          <span class="text-slate-300 truncate max-w-[180px]">
                            {account.root_folder_id}
                          </span>
                        </div>
                      </Show>
                    </div>

                    {/* Cloud Storage Quota Bar */}
                    <Show
                      when={(() => {
                        const qv = quota();
                        return qv && qv.supported && qv.total_bytes > 0 ? qv : null;
                      })()}
                      fallback={
                        <Show
                          when={(() => {
                            const qv = quota();
                            return qv && qv.supported && qv.error ? qv : null;
                          })()}
                        >
                          {(qErr) => (
                            <div
                              class="bg-slate-900/50 px-2.5 py-2 rounded-lg border border-slate-800/70 flex items-center justify-between text-[11px]"
                              title={qErr().error}
                            >
                              <span class="text-slate-500">Quota unavailable</span>
                              <button
                                type="button"
                                disabled={quotasLoadingSignal.value}
                                onClick={() => void fetchHostQuotas(true)}
                                class="text-slate-500 hover:text-indigo-400 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                title={qErr().error || "Retry cloud storage quota"}
                              >
                                <span
                                  class={
                                    quotasLoadingSignal.value ? "animate-spin inline-flex" : "inline-flex"
                                  }
                                >
                                  {Icons.refresh("w-3 h-3")}
                                </span>
                                <span class="text-[10px]">Retry</span>
                              </button>
                            </div>
                          )}
                        </Show>
                      }
                    >
                      {(q) => (
                        <div class="bg-slate-900/70 p-2.5 rounded-lg border border-slate-800/80 space-y-1.5">
                          <div class="flex items-center justify-between text-[11px]">
                            <span class="text-slate-400 font-semibold">Cloud Storage</span>
                            <div class="flex items-center gap-2 font-mono text-slate-300">
                              <span>
                                {formatQuotaBytes(q().used_bytes)} /{" "}
                                {formatQuotaBytes(q().total_bytes)}
                              </span>
                              <button
                                type="button"
                                disabled={quotasLoadingSignal.value}
                                onClick={() => void fetchHostQuotas(true)}
                                class="text-slate-500 hover:text-indigo-400 disabled:opacity-50 cursor-pointer"
                                title="Refresh cloud storage quota"
                              >
                                <span
                                  class={
                                    quotasLoadingSignal.value
                                      ? "animate-spin inline-flex text-indigo-400"
                                      : "inline-flex"
                                  }
                                >
                                  {Icons.refresh("w-3 h-3")}
                                </span>
                              </button>
                            </div>
                          </div>
                          <div class="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                            <div
                              class={`h-1.5 rounded-full transition-all ${
                                q().used_percent > 90
                                  ? "bg-rose-500"
                                  : q().used_percent > 75
                                    ? "bg-amber-500"
                                    : "bg-emerald-500"
                              }`}
                              style={{ width: `${Math.min(100, Math.max(1, q().used_percent))}%` }}
                            />
                          </div>
                          <div class="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                            <span>{formatQuotaBytes(q().free_bytes)} free</span>
                            <span>{q().used_percent.toFixed(1)}% used</span>
                          </div>
                        </div>
                      )}
                    </Show>
                  </div>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}
