import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { applyImportConfig, closeImportModal, importingLoadingSignal } from "../../signals";

function ImportingSpinner(): JSX.Element {
  return (
    <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
}

function ImportApplyButton(props: { totalSelected: number }): JSX.Element {
  return (
    <button
      type="button"
      disabled={importingLoadingSignal.value || props.totalSelected === 0}
      onClick={() => void applyImportConfig()}
      class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all disabled:opacity-40 flex items-center gap-2"
    >
      <Show
        when={importingLoadingSignal.value}
        fallback={<><span>{Icons.download("w-3.5 h-3.5")}</span><span>Import {props.totalSelected} Selected {props.totalSelected === 1 ? "Account" : "Accounts"}</span></>}
      >
        <ImportingSpinner />
        <span>Importing...</span>
      </Show>
    </button>
  );
}

export function ImportModalFooter(props: { totalSelected: number }): JSX.Element {
  return (
    <div class="flex items-center justify-between gap-3 pt-3 border-t border-slate-800 shrink-0">
      <button
        type="button"
        onClick={closeImportModal}
        class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
      >
        Cancel
      </button>
      <ImportApplyButton totalSelected={props.totalSelected} />
    </div>
  );
}
