import { Show, type JSX } from "solid-js";
import FolderSyncModal from "../FolderSyncModal";
import PreviewModal from "../PreviewModal";
import PrimeContextMenu from "../PrimeContextMenu";
import RenameModal from "../RenameModal";
import UploadModal from "../UploadModal";
import type { ExplorerController } from "./useExplorerState";

function ContextMenuHost(props: { ctrl: ExplorerController }): JSX.Element {
  const { props: p, sig, clip, deleteItem, handleCopyToHost, handleDownloadToLocal, handleShareAction, handlePreviewItem } = props.ctrl;
  return (
    <PrimeContextMenu
      menuState={sig.contextMenu[0]()}
      hostname={props.ctrl.accountCtx().hostname}
      accountTitle={props.ctrl.accountCtx().accountTitle}
      accounts={p.accounts || []}
      clipboardItem={p.clipboardItem ?? null}
      onClose={() => sig.contextMenu[1](null)}
      onCut={clip.handleCutItem}
      onCopy={clip.handleCopyItem}
      onPaste={clip.handlePasteItem}
      onCopyToHost={handleCopyToHost}
      onSyncFolderDialog={(item) => sig.syncFolderTarget[1](item)}
      onDownloadToLocal={handleDownloadToLocal}
      onRename={(item) => sig.renameTarget[1](item)}
      onShareAction={handleShareAction}
      onPreview={handlePreviewItem}
      onDelete={deleteItem}
    />
  );
}

function RenameAndPreviewModals(props: { ctrl: ExplorerController }): JSX.Element {
  const { sig, nav, showToast, accountCtx } = props.ctrl;
  return (
    <>
      <Show when={sig.renameTarget[0]()}>
        {(target) => (
          <RenameModal
            item={target()}
            hostname={accountCtx().hostname}
            accountTitle={accountCtx().accountTitle}
            onClose={() => sig.renameTarget[1](null)}
            onSuccess={(n) => { showToast(`Renamed to "${n}"`); nav.reload(); }}
          />
        )}
      </Show>
      <Show when={sig.previewTarget[0]()}>
        {(target) => <PreviewModal item={target()} hostname={accountCtx().hostname} onClose={() => sig.previewTarget[1](null)} onCopyToast={showToast} />}
      </Show>
    </>
  );
}

function UploadAndSyncModals(props: { ctrl: ExplorerController }): JSX.Element {
  const { props: p, sig, nav, showToast, accountCtx, currentFldID } = props.ctrl;
  return (
    <>
      <Show when={sig.showUploadModal[0]()}>
        <UploadModal hostname={accountCtx().hostname} accountTitle={accountCtx().accountTitle} currentFolderID={currentFldID()} onClose={() => sig.showUploadModal[1](false)} onComplete={nav.reload} />
      </Show>
      <Show when={sig.syncFolderTarget[0]()}>
        {(folder) => (
          <FolderSyncModal
            srcFolder={folder()}
            srcHostname={accountCtx().hostname}
            srcAccountTitle={accountCtx().accountTitle}
            accounts={p.accounts || []}
            onClose={() => sig.syncFolderTarget[1](null)}
            onStarted={(taskId, label) => {
              if (taskId) sig.activeFolderTaskId[1](taskId);
              sig.copyStatus[1]({ text: `Starting ${label}...`, pct: 3 });
              showToast(`Started ${label}`);
            }}
            onSaved={(msg) => showToast(msg)}
          />
        )}
      </Show>
    </>
  );
}

export default function ExplorerModals(props: { ctrl: ExplorerController }): JSX.Element {
  return (
    <>
      <ContextMenuHost ctrl={props.ctrl} />
      <RenameAndPreviewModals ctrl={props.ctrl} />
      <UploadAndSyncModals ctrl={props.ctrl} />
    </>
  );
}
