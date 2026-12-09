import { For, Show, onMount, type JSX } from "solid-js";
import { FM_STYLES } from "./styles";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import DoodstreamManager from "./components/DoodstreamManager";
import AccountsDirectory from "./components/AccountsDirectory";
import {
  selectedAccountSignal,
  clipboardItemSignal,
  accountsComputed,
  fetchHostConfigs,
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
                  <span class={`fm-acc-badge fm-badge-${selectedAccount.hostname}`}>
                    {selectedAccount.serviceName}
                  </span>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:10px;">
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
                  onBack={onBack}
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
