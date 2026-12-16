import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { IconReload } from "../../icons";
import type { ClipboardItem } from "../../signals";
import type { ExplorerController } from "./useExplorerState";

function PasteButton(props: { clip: ClipboardItem; onPaste: () => void }): JSX.Element {
  const srcLabel = () => (props.clip.srcHostname === "local" ? "Local File" : props.clip.srcHostname);
  return (
    <button
      class="fm-tool-btn inline-flex items-center gap-1.5"
      style="background:rgba(79,70,229,0.2);border-color:rgba(99,102,241,0.5);color:#c7d2fe;"
      onClick={() => props.onPaste()}
      title={`Paste "${props.clip.fileName}" from ${srcLabel()} into this folder`}
    >
      {Icons.copy("w-3.5 h-3.5")}
      <span>Paste "{props.clip.fileName}" ({srcLabel()})</span>
    </button>
  );
}

function ClipboardControls(props: {
  clipboardItem: ClipboardItem | null | undefined;
  onPaste: () => void;
  onClear: () => void;
}): JSX.Element {
  return (
    <Show when={props.clipboardItem}>
      {(clip) => (
        <>
          <PasteButton clip={clip()} onPaste={props.onPaste} />
          <button
            class="fm-tool-btn inline-flex items-center"
            style="padding:5px 8px;color:#94a3b8;"
            onClick={() => props.onClear()}
            title="Clear clipboard"
          >
            {Icons.close("w-3 h-3")}
          </button>
        </>
      )}
    </Show>
  );
}

function AccountBadge(props: { title: string }): JSX.Element {
  return (
    <Show when={props.title}>
      <div class="fm-account-pill">
        <span class="fm-account-dot" />
        <span class="fm-account-pill-label">Account:</span>
        <strong class="fm-account-pill-title">{props.title}</strong>
      </div>
    </Show>
  );
}

export default function ExplorerToolbar(props: { ctrl: ExplorerController }): JSX.Element {
  return (
    <div class="fm-toolbar">
      <div class="fm-toolbar-left">
        <Show when={props.ctrl.props.onBack}>
          <button class="fm-tool-btn fm-tool-btn-back" onClick={() => props.ctrl.props.onBack?.()}>← Back to Accounts</button>
        </Show>
        <button class="fm-tool-btn fm-tool-btn-primary inline-flex items-center gap-1.5" onClick={() => props.ctrl.sig.showUploadModal[1](true)}>
          {Icons.cloudUpload("w-3.5 h-3.5")}<span>Upload</span>
        </button>
        <button class="fm-tool-btn inline-flex items-center gap-1.5" onClick={props.ctrl.createFolder}>
          {Icons.folder("w-3.5 h-3.5")}<span>Create Folder</span>
        </button>
        <button class="fm-tool-btn" onClick={props.ctrl.nav.reload}><IconReload /> Reload</button>
        <ClipboardControls
          clipboardItem={props.ctrl.props.clipboardItem}
          onPaste={() => props.ctrl.clip.handlePasteItem(null)}
          onClear={() => props.ctrl.props.setClipboardItem?.(null)}
        />
      </div>
      <AccountBadge title={props.ctrl.accountCtx().accountTitle} />
    </div>
  );
}
