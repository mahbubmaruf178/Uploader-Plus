import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  directUrlSignal,
  handleStartURLUpload,
  handleStartUpload,
  loadingSignal,
  localFilesSignal,
  uploadModeSignal,
} from "../../signals";

function LoadingSpinnerLabel(): JSX.Element {
  return (
    <>
      <svg class="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
        <path
          class="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
      <span>Initiating...</span>
    </>
  );
}

function SubmitUploadButton(): JSX.Element {
  const isUrl = () => uploadModeSignal.value === "url";
  const isDisabled = () =>
    loadingSignal.value ||
    (isUrl() ? directUrlSignal.value.trim() === "" : localFilesSignal.value.length === 0);

  return (
    <button
      type="button"
      onClick={() => void (isUrl() ? handleStartURLUpload() : handleStartUpload())}
      disabled={isDisabled()}
      class="flex-1 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all disabled:opacity-40 inline-flex items-center justify-center gap-1.5 cursor-pointer"
    >
      <Show
        when={loadingSignal.value}
        fallback={
          <>
            {Icons.cloudUpload("w-4 h-4")}
            <span>{isUrl() ? "Stream URL to Cloud" : "Start Host Upload"}</span>
          </>
        }
      >
        <LoadingSpinnerLabel />
      </Show>
    </button>
  );
}

export function NewUploadFooter(props: { onClose: () => void }): JSX.Element {
  return (
    <div class="flex gap-3 pt-2">
      <SubmitUploadButton />
      <button
        type="button"
        onClick={props.onClose}
        class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
      >
        Cancel
      </button>
    </div>
  );
}
