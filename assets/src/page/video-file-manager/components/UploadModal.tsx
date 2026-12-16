import { Show, type JSX } from "solid-js";
import type { UploadModalProps } from "./upload-modal/types";
import { useUploadModal } from "./upload-modal/useUploadModal";
import { UploadModalHeader } from "./upload-modal/UploadModalHeader";
import { UploadErrorBanner, UploadSuccessBanner } from "./upload-modal/UploadStatusBanners";
import {
  FolderIdInput,
  LocalFileSelector,
  UploadProgressBox,
} from "./upload-modal/UploadFormFields";
import { UploadModalFooter } from "./upload-modal/UploadModalFooter";

export type { UploadModalProps };

export default function UploadModal(props: UploadModalProps): JSX.Element {
  const vm = useUploadModal(props);

  return (
    <div style="position:fixed;inset:0;background:rgba(0,0,0,0.7);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:999;padding:16px;">
      <div style="background:#0D1424;border:1px solid #1e293b;border-radius:16px;width:100%;max-width:540px;padding:24px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.5);display:flex;flex-direction:column;gap:18px;">
        <UploadModalHeader hostname={props.hostname} accountTitle={props.accountTitle} onClose={props.onClose} />
        <UploadErrorBanner error={vm.uploadError()} />
        <UploadSuccessBanner result={vm.uploadResult()} videoUrl={vm.videoURL()} />
        <div style="display:flex;flex-direction:column;gap:14px;">
          <LocalFileSelector files={vm.localFiles()} value={vm.selectedFilePath()} disabled={vm.uploading()} onChange={vm.setSelectedFilePath} />
          <FolderIdInput value={vm.targetFolderID()} disabled={vm.uploading()} onChange={vm.setTargetFolderID} />
          <Show when={vm.uploading() && vm.progress()}>
            {(prog) => <UploadProgressBox hostname={props.hostname} progress={prog()} />}
          </Show>
        </div>
        <UploadModalFooter uploading={vm.uploading()} hasResult={Boolean(vm.uploadResult())} onClose={props.onClose} onStart={vm.handleStartUpload} />
      </div>
    </div>
  );
}
