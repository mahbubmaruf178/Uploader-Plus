import { Show, type JSX } from "solid-js";
import { errorSignal, showAddModalSignal, uploadModeSignal } from "../signals";
import {
  NewUploadErrorBanner,
  NewUploadHeader,
  UploadModeTabs,
} from "./new-upload/NewUploadHeader";
import { HostProviderSelect, LocalFilePicker } from "./new-upload/HostProviderSelect";
import { DirectUrlFields } from "./new-upload/DirectUrlFields";
import { NewUploadFooter } from "./new-upload/NewUploadFooter";

export default function NewUploadModal(): JSX.Element {
  const onClose = () => {
    showAddModalSignal.value = false;
    errorSignal.value = null;
  };

  return (
    <Show when={showAddModalSignal.value}>
      <div class="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn">
        <div class="bg-[#0D1424] border border-slate-800 rounded-2xl p-6 shadow-2xl w-full max-w-lg space-y-5">
          <NewUploadHeader onClose={onClose} />
          <UploadModeTabs />
          <NewUploadErrorBanner />
          <div class="space-y-4">
            <HostProviderSelect />
            <Show when={uploadModeSignal.value === "url"} fallback={<LocalFilePicker />}>
              <DirectUrlFields />
            </Show>
          </div>
          <NewUploadFooter onClose={onClose} />
        </div>
      </div>
    </Show>
  );
}
