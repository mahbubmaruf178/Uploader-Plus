import { Show, type JSX } from "solid-js";
import { fileStore, type LocalFileEntry } from "../../signals";
import { DestinationFolderPicker } from "./DestinationFolderPicker";
import { HostAccountSelector } from "./HostAccountSelector";
import { HostUploadFooter } from "./HostUploadFooter";
import { HostUploadHeader } from "./HostUploadHeader";
import { UploadLogsPanel } from "./UploadLogsPanel";
import { UploadProgressCard } from "./UploadProgressCard";
import { UploadResultCard } from "./UploadResultCard";
import {
  changeUploadAccount,
  changeUploadHost,
  updateUploadFolder,
  useHostUploadMeta,
  useRemoteFolders,
} from "./useHostUploadModal";

function UploadErrorAlert(props: { message: string }): JSX.Element {
  return (
    <div class="bg-rose-500/10 border border-rose-500/30 p-4 rounded-xl flex items-center gap-3 text-rose-400 text-xs font-semibold">
      <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <span>{props.message}</span>
    </div>
  );
}

function UploadFeedbackSection(): JSX.Element {
  const prog = () => fileStore.activeUploadProgress.value;
  const res = () => fileStore.uploadResult.value;
  return (
    <>
      <Show when={prog()}>{(p) => <UploadProgressCard {...p()} />}</Show>
      <Show when={res()}>
        {(r) => <UploadResultCard linkText={r().url || r().formattedUrl || r().filecode || ""} />}
      </Show>
      <Show when={fileStore.uploadError.value}>{(e) => <UploadErrorAlert message={e()} />}</Show>
    </>
  );
}

function HostUploadBody(): JSX.Element {
  const { modal, providerAccounts, selectableProviders } = useHostUploadMeta();
  const remote = useRemoteFolders(modal);
  return (
    <div class="p-6 space-y-5 overflow-y-auto flex-1 thin-scroll">
      <HostAccountSelector
        hostname={modal().hostname}
        accountTitle={modal().accountTitle || ""}
        disabled={fileStore.isUploadingHost.value}
        providers={selectableProviders()}
        accounts={providerAccounts()}
        onHostChange={(h) => changeUploadHost(h, remote.clear)}
        onAccountChange={(a) => changeUploadAccount(a, remote.clear)}
      />
      <Show when={modal().hostname !== "all"}>
        <DestinationFolderPicker
          folderID={modal().folderID || ""}
          folders={remote.folders()}
          loading={remote.loading()}
          disabled={fileStore.isUploadingHost.value}
          onChange={updateUploadFolder}
        />
      </Show>
      <UploadFeedbackSection />
      <UploadLogsPanel logs={fileStore.uploadLogs.value} active={Boolean(modal().open && modal().item)} />
    </div>
  );
}

export function HostUploadDialog(props: { item: LocalFileEntry }): JSX.Element {
  const { hostMeta } = useHostUploadMeta();
  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div class="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden max-w-2xl w-full flex flex-col max-h-[90vh]">
        <HostUploadHeader item={props.item} label={hostMeta().label} icon={hostMeta().icon} />
        <HostUploadBody />
        <HostUploadFooter
          hasResult={Boolean(fileStore.uploadResult.value)}
          isUploading={fileStore.isUploadingHost.value}
        />
      </div>
    </div>
  );
}
