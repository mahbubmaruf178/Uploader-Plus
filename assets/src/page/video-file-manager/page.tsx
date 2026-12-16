import { Show, onMount, type JSX } from "solid-js";
import "./video-file-manager.css";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import DoodstreamManager from "./components/DoodstreamManager";
import AccountsDirectory from "./components/AccountsDirectory";
import { AccountDetailHeader } from "./components/page/AccountDetailHeader";
import {
  accountsComputed,
  clipboardItemSignal,
  fetchHostConfigs,
  selectedAccountSignal,
  setSharedClipboard,
  type CloudAccountEntry,
} from "./signals";

function AccountExplorerView(props: { account: CloudAccountEntry }): JSX.Element {
  return (
    <>
      <AccountDetailHeader
        account={props.account}
        onBack={() => { selectedAccountSignal.value = null; }}
      />
      <div style="flex:1;overflow:auto;">
        <ErrorBoundary
          name={`CloudExplorer:${props.account.hostname}`}
          resetKey={props.account.key}
          variant="inline"
        >
          <DoodstreamManager
            hostname={props.account.hostname}
            accountTitle={props.account.title}
            accounts={accountsComputed.value}
            clipboardItem={clipboardItemSignal.value}
            setClipboardItem={setSharedClipboard}
          />
        </ErrorBoundary>
      </div>
    </>
  );
}

export function VideoFileManagerPage(): JSX.Element {
  onMount(() => {
    fetchHostConfigs();
  });

  return (
    <div
      class="bg-[#0B0F19]"
      style="height:100%;display:flex;flex-direction:column;min-height:100%;overflow-y:auto;"
    >
      <Show
        when={selectedAccountSignal.value}
        keyed
        fallback={<ErrorBoundary name="AccountsDirectory" variant="inline"><AccountsDirectory /></ErrorBoundary>}
      >
        {(selectedAccount) => <AccountExplorerView account={selectedAccount} />}
      </Show>
    </div>
  );
}

export { VideoFileManagerPage as VideoFileManager };
export default VideoFileManagerPage;
