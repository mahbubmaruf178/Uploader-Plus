import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  closeExportModal,
  copyExportConfig,
  downloadExportConfig,
  exportingLoadingSignal,
  selectedExportHostsSignal,
} from "../../signals";

function ExportActionButtons(props: { totalAccountsInSelected: number; disabled: boolean }): JSX.Element {
  return (
    <div class="flex items-center gap-2 w-full sm:w-auto">
      <button
        type="button"
        disabled={props.disabled}
        onClick={() => void copyExportConfig()}
        class="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
      >
        <span>{Icons.copy("w-3.5 h-3.5")}</span>
        <span>Copy JSON</span>
      </button>
      <button
        type="button"
        disabled={props.disabled}
        onClick={() => void downloadExportConfig()}
        class="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
      >
        <span>{Icons.download("w-3.5 h-3.5")}</span>
        <span>{exportingLoadingSignal.value ? "Exporting..." : `Download File (${props.totalAccountsInSelected})`}</span>
      </button>
    </div>
  );
}

export function ExportModalFooter(props: { totalAccountsInSelected: number }): JSX.Element {
  const disabled = () => exportingLoadingSignal.value || selectedExportHostsSignal.value.length === 0;
  return (
    <div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-800 shrink-0">
      <button
        type="button"
        onClick={closeExportModal}
        class="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
      >
        Cancel
      </button>
      <ExportActionButtons totalAccountsInSelected={props.totalAccountsInSelected} disabled={disabled()} />
    </div>
  );
}
