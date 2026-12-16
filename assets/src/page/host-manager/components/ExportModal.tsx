import { Show, createMemo, type JSX } from "solid-js";
import { exportModalOpenSignal, getServicesList, selectedExportHostsSignal } from "../signals";
import { ExportJsonPreview } from "./export-modal/ExportJsonPreview";
import { ExportModalFooter } from "./export-modal/ExportModalFooter";
import { ExportModalHeader } from "./export-modal/ExportModalHeader";
import { ExportSelectionGrid } from "./export-modal/ExportSelectionGrid";

export function ExportModal(): JSX.Element {
  const services = createMemo(() => getServicesList().filter((s) => s.upload && s.upload.length > 0));
  const totalAccountsInSelected = createMemo(() =>
    services().filter((s) => selectedExportHostsSignal.value.includes(s.key)).reduce((acc, s) => acc + s.upload.length, 0)
  );
  const allSelected = createMemo(() => {
    const list = services();
    return list.length > 0 && list.every((s) => selectedExportHostsSignal.value.includes(s.key));
  });

  return (
    <Show when={exportModalOpenSignal.value}>
      <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
        <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-xl w-full p-4 sm:p-6 shadow-2xl space-y-5 max-h-[90dvh] flex flex-col">
          <ExportModalHeader />
          <div class="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin">
            <ExportSelectionGrid
              services={services()}
              totalAccountsInSelected={totalAccountsInSelected()}
              allSelected={allSelected()}
            />
            <ExportJsonPreview />
          </div>
          <ExportModalFooter totalAccountsInSelected={totalAccountsInSelected()} />
        </div>
      </div>
    </Show>
  );
}
