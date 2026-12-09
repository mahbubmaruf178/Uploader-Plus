import { For, Show, createMemo, createSignal, type JSX } from "solid-js";
import { Icons, getHostIcon } from "@/components/Icons";
import {
  hostsSignal,
  exportModalOpenSignal,
  selectedExportHostsSignal,
  exportingLoadingSignal,
  closeExportModal,
  toggleExportHost,
  selectAllExportHosts,
  downloadExportConfig,
  copyExportConfig,
  getServicesList,
} from "../signals";

export function ExportModal(): JSX.Element {
  const [showPreview, setShowPreview] = createSignal(false);

  const previewJSON = createMemo(() => {
    const open = exportModalOpenSignal.value;
    const hosts = hostsSignal.value;
    const selected = selectedExportHostsSignal.value;
    if (!open || !hosts) return "{}";
    const filtered: Record<string, any> = {};
    selected.forEach((k) => {
      if (hosts[k]) filtered[k] = hosts[k];
    });
    return JSON.stringify(filtered, null, 2);
  });

  const services = createMemo(() =>
    getServicesList().filter((s) => s.upload && s.upload.length > 0)
  );

  const totalAccountsInSelected = createMemo(() => {
    const selected = selectedExportHostsSignal.value;
    return services()
      .filter((s) => selected.includes(s.key))
      .reduce((acc, s) => acc + s.upload.length, 0);
  });

  const allSelected = createMemo(() => {
    const list = services();
    const selected = selectedExportHostsSignal.value;
    return list.length > 0 && list.every((s) => selected.includes(s.key));
  });

  return (
    <Show when={exportModalOpenSignal.value}>
      <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
        <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-xl w-full p-4 sm:p-6 shadow-2xl space-y-5 max-h-[90dvh] flex flex-col">
          {/* Header */}
          <div class="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold">
                {Icons.upload("w-4 h-4")}
              </div>
              <div>
                <h3 class="text-base sm:text-lg font-bold text-white">Export Host Configuration</h3>
                <p class="text-[11px] text-slate-400">
                  Export configured cloud &amp; video host credentials to JSON
                </p>
              </div>
            </div>
            <button
              onClick={closeExportModal}
              class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/60 transition-colors"
            >
              {Icons.close("w-4 h-4")}
            </button>
          </div>

          {/* Body / Content */}
          <div class="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin">
            {/* Selection Controls Bar */}
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-300">
                Select Providers to Export ({selectedExportHostsSignal.value.length} of{" "}
                {services().length} selected, {totalAccountsInSelected()} accounts)
              </span>
              <div class="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => selectAllExportHosts(!allSelected())}
                  class="text-indigo-400 hover:text-indigo-300 font-semibold"
                >
                  {allSelected() ? "Deselect All" : "Select All"}
                </button>
              </div>
            </div>

            {/* Services Checklist Grid */}
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <For each={services()}>
                {(service) => {
                  const isChecked = () => selectedExportHostsSignal.value.includes(service.key);
                  const count = () => (service.upload ? service.upload.length : 0);
                  return (
                    <label
                      class={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                        isChecked()
                          ? "bg-indigo-950/20 border-indigo-500/40 text-white"
                          : "bg-slate-900/60 border-slate-800/80 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <div class="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked()}
                          onChange={() => toggleExportHost(service.key)}
                          class="w-4 h-4 rounded text-indigo-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer"
                        />
                        <span class="shrink-0 flex items-center text-slate-300">
                          {typeof service.icon === "function"
                            ? service.icon("w-4 h-4")
                            : getHostIcon(service.key, "w-4 h-4")}
                        </span>
                        <span class="text-xs font-semibold truncate">{service.name}</span>
                      </div>
                      <span
                        class={`text-[10px] px-2 py-0.5 rounded-md font-bold uppercase shrink-0 ${
                          service.badge || "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {count()} {count() === 1 ? "acc" : "accs"}
                      </span>
                    </label>
                  );
                }}
              </For>
            </div>

            <Show when={services().length === 0}>
              <div class="p-6 text-center text-xs text-slate-500 bg-slate-900/40 rounded-xl border border-slate-800/60">
                No host accounts currently configured to export.
              </div>
            </Show>

            {/* JSON Preview Toggle */}
            <div class="pt-2">
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                class="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-200"
              >
                <span>
                  {showPreview()
                    ? Icons.chevronDown("w-3.5 h-3.5")
                    : Icons.chevronRight("w-3.5 h-3.5")}
                </span>
                <span>Preview Raw JSON Payload</span>
              </button>

              <Show when={showPreview()}>
                <div class="mt-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 max-h-48 overflow-y-auto whitespace-pre-wrap break-all">
                  {previewJSON()}
                </div>
              </Show>
            </div>
          </div>

          {/* Footer Actions */}
          <div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-800 shrink-0">
            <button
              type="button"
              onClick={closeExportModal}
              class="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>

            <div class="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                disabled={exportingLoadingSignal.value || selectedExportHostsSignal.value.length === 0}
                onClick={() => void copyExportConfig()}
                class="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <span>{Icons.copy("w-3.5 h-3.5")}</span>
                <span>Copy JSON</span>
              </button>

              <button
                type="button"
                disabled={exportingLoadingSignal.value || selectedExportHostsSignal.value.length === 0}
                onClick={() => void downloadExportConfig()}
                class="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <span>{Icons.download("w-3.5 h-3.5")}</span>
                <span>
                  {exportingLoadingSignal.value
                    ? "Exporting..."
                    : `Download File (${totalAccountsInSelected()})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Show>
  );
}
