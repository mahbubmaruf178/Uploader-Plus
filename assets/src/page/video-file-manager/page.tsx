import { For, Show, onMount, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import { getProviderBadge } from "@/lib/providers";
import { FM_STYLES } from "./styles";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import DoodstreamManager from "./components/DoodstreamManager";
import AccountsDirectory from "./components/AccountsDirectory";
import {
  selectedAccountSignal,
  clipboardItemSignal,
  accountsComputed,
  cloudQuotasSignal,
  cloudQuotasLoadingSignal,
  fetchHostConfigs,
  fetchCloudQuotas,
  formatQuotaBytes,
  setSharedClipboard,
  type ClipboardItem,
} from "./signals";

export function VideoFileManagerPage(): JSX.Element {
  onMount(() => {
    fetchHostConfigs();
  });

  const setClipboardItem = (item: ClipboardItem | null) => {
    setSharedClipboard(item);
  };

  const onBack = () => {
    selectedAccountSignal.value = null;
  };

  return (
    <div
      class="bg-[#0B0F19]"
      style="height:100%;display:flex;flex-direction:column;min-height:100%;overflow-y:auto;"
    >
      <style>{FM_STYLES}</style>

      <Show
        when={selectedAccountSignal.value}
        keyed
        fallback={
          <ErrorBoundary name="AccountsDirectory" variant="inline">
            <AccountsDirectory />
          </ErrorBoundary>
        }
      >
        {(selectedAccount) => (
          <>
            {/* View: Account Files and Folders */}
            <div class="fm-detail-header">
              <div style="display:flex;align-items:center;gap:12px;">
                <button
                  class="fm-back-btn"
                  onClick={onBack}
                  title="Back to accounts table list"
                >
                  ← Back to Accounts
                </button>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span style="display:inline-flex;align-items:center;color:#818cf8;">
                    {typeof selectedAccount.emoji === "function"
                      ? selectedAccount.emoji("w-4 h-4")
                      : selectedAccount.emoji}
                  </span>
                  <h2 style="font-size:15px;font-weight:800;color:#f8fafc;margin:0;">
                    {selectedAccount.title || selectedAccount.label}
                  </h2>
                  <span
                    class={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${getProviderBadge(selectedAccount.hostname).cls}`}
                  >
                    {selectedAccount.serviceName}
                  </span>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:10px;">
                <Show
                  when={(() => {
                    const qv =
                      cloudQuotasSignal.value[
                        `${selectedAccount.hostname}-${selectedAccount.title}`
                      ];
                    return qv && qv.supported && qv.total_bytes > 0 ? qv : null;
                  })()}
                >
                  {(q) => (
                    <div
                      class="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono"
                      title={`Used: ${formatQuotaBytes(q().used_bytes)} · Free: ${formatQuotaBytes(q().free_bytes)} · Total: ${formatQuotaBytes(q().total_bytes)} (${q().used_percent.toFixed(1)}% used)`}
                    >
                      <span class="text-emerald-400 font-bold">
                        {formatQuotaBytes(q().free_bytes)} free
                      </span>
                      <span class="text-slate-600">/</span>
                      <span class="text-slate-300">{formatQuotaBytes(q().total_bytes)}</span>
                      <div class="w-12 h-1.5 rounded-full bg-slate-950 overflow-hidden">
                        <div
                          class={`h-1.5 rounded-full ${
                            q().used_percent > 90
                              ? "bg-rose-500"
                              : q().used_percent > 75
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(1, q().used_percent))}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={cloudQuotasLoadingSignal.value}
                        onClick={() => void fetchCloudQuotas(true)}
                        class="text-slate-500 hover:text-indigo-400 disabled:opacity-50 cursor-pointer"
                        title="Refresh drive storage quota"
                      >
                        <span
                          class={
                            cloudQuotasLoadingSignal.value
                              ? "animate-spin inline-flex text-indigo-400"
                              : "inline-flex"
                          }
                        >
                          {Icons.refresh("w-3 h-3")}
                        </span>
                      </button>
                    </div>
                  )}
                </Show>
                <A
                  href="/compare"
                  class="fm-back-btn"
                  style="text-decoration:none;border-color:rgba(99,102,241,0.45);color:#c7d2fe;"
                  title="Open Dual-Pane Visual Folder Comparison"
                >
                  ⇄ Compare Folders
                </A>
                <span style="font-size:11px;color:#94a3b8;font-weight:600;">Switch Account:</span>
                <select
                  class="fm-account-selector"
                  value={selectedAccount.key}
                  onChange={(e) => {
                    const found = accountsComputed.value.find(
                      (a) => a.key === e.currentTarget.value
                    );
                    if (found) selectedAccountSignal.value = found;
                  }}
                >
                  <For each={accountsComputed.value}>
                    {(a) => (
                      <option value={a.key} selected={a.key === selectedAccount.key}>
                        {a.title || a.label} ({a.serviceName})
                      </option>
                    )}
                  </For>
                </select>
              </div>
            </div>

            <div style="flex:1;overflow:auto;">
              <ErrorBoundary
                name={`CloudExplorer:${selectedAccount.hostname}`}
                resetKey={selectedAccount.key}
                variant="inline"
              >
                <DoodstreamManager
                  hostname={selectedAccount.hostname}
                  accountTitle={selectedAccount.title}
                  accounts={accountsComputed.value}
                  clipboardItem={clipboardItemSignal.value}
                  setClipboardItem={setClipboardItem}
                />
              </ErrorBoundary>
            </div>
          </>
        )}
      </Show>
    </div>
  );
}

export { VideoFileManagerPage as VideoFileManager };
export default VideoFileManagerPage;
