import { For, Show, createMemo, createSignal, type JSX } from "solid-js";
import { Icons, getHostIcon } from "@/components/Icons";
import {
  importModalOpenSignal,
  importRawJSONSignal,
  importParsedConfigSignal,
  importSelectedHostsSignal,
  importSelectedAccountsSignal,
  importModeSignal,
  importingLoadingSignal,
  closeImportModal,
  handleImportFile,
  parseImportJSON,
  toggleImportHost,
  toggleImportAccount,
  selectAllImport,
  applyImportConfig,
} from "../signals";
import { getHostMeta } from "../helpers";

export function ImportModal(): JSX.Element {
  const [activeTab, setActiveTab] = createSignal<"file" | "paste">("file");
  const [expandedHosts, setExpandedHosts] = createSignal<Record<string, boolean>>({});
  let fileInputRef: HTMLInputElement | undefined;

  const hostEntries = createMemo(() => {
    const parsed = importParsedConfigSignal.value;
    return parsed?.hosts ? Object.values(parsed.hosts) : [];
  });

  const totalSelectedAccounts = createMemo(() => {
    const selectedHosts = importSelectedHostsSignal.value;
    const selectedAccounts = importSelectedAccountsSignal.value;
    let total = 0;
    hostEntries().forEach((h) => {
      if (selectedHosts[h.key]) {
        const accMap = selectedAccounts[h.key] || {};
        total += Object.values(accMap).filter(Boolean).length;
      }
    });
    return total;
  });

  const toggleExpand = (key: string) => {
    setExpandedHosts((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const onDragOver = (e: DragEvent) => {
    e.preventDefault();
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.[0]) {
      handleImportFile(e.dataTransfer.files[0]);
    }
  };

  return (
    <Show when={importModalOpenSignal.value}>
      <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
        <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl space-y-5 max-h-[92dvh] flex flex-col">
          {/* Header */}
          <div class="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold">
                {Icons.download("w-4 h-4")}
              </div>
              <div>
                <h3 class="text-base sm:text-lg font-bold text-white">Import Host Configuration</h3>
                <p class="text-[11px] text-slate-400">
                  Upload a host.json config file and choose which hosts &amp; accounts to add
                </p>
              </div>
            </div>
            <button
              onClick={closeImportModal}
              class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/60 transition-colors"
            >
              {Icons.close("w-4 h-4")}
            </button>
          </div>

          {/* Body / Content */}
          <div class="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin">
            {/* Input Tabs (Upload File vs Paste JSON) */}
            <div class="flex items-center gap-2 border-b border-slate-800 pb-2">
              <button
                type="button"
                onClick={() => setActiveTab("file")}
                class={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                  activeTab() === "file"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-900 text-slate-400 hover:text-slate-200"
                }`}
              >
                {Icons.folder("w-3.5 h-3.5")}
                <span>Upload JSON File</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("paste")}
                class={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                  activeTab() === "paste"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-900 text-slate-400 hover:text-slate-200"
                }`}
              >
                {Icons.edit("w-3.5 h-3.5")}
                <span>Paste Raw JSON</span>
              </button>
            </div>

            {/* File Upload Dropzone */}
            <Show when={activeTab() === "file"}>
              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".json,application/json"
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    if (file) handleImportFile(file);
                    e.currentTarget.value = "";
                  }}
                  class="hidden"
                />
                <div
                  onDragOver={onDragOver}
                  onDrop={onDrop}
                  onClick={() => fileInputRef?.click()}
                  class="border-2 border-dashed border-slate-700/80 hover:border-indigo-500/80 bg-slate-900/40 hover:bg-indigo-950/10 rounded-2xl p-6 text-center cursor-pointer transition-all space-y-2 group"
                >
                  <div class="text-indigo-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                    {Icons.folder("w-10 h-10")}
                  </div>
                  <div class="text-xs font-bold text-slate-200">
                    Click to select or drag &amp; drop a{" "}
                    <span class="text-indigo-400">host.json</span> file
                  </div>
                  <div class="text-[11px] text-slate-500">
                    Accepts Uploader Plus host configuration exports (.json)
                  </div>
                </div>
              </div>
            </Show>

            {/* Raw JSON Paste Area */}
            <Show when={activeTab() === "paste"}>
              <div>
                <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Raw JSON Content
                </label>
                <textarea
                  rows={5}
                  placeholder='Paste host.json content here e.g. { "ftp": { ... }, "doodstream": { ... } }'
                  value={importRawJSONSignal.value}
                  onInput={(e) => parseImportJSON(e.currentTarget.value)}
                  class="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs font-mono focus:border-indigo-500 outline-none placeholder:text-slate-600 resize-y"
                />
              </div>
            </Show>

            {/* Parsing Error Banner */}
            <Show when={importParsedConfigSignal.value?.error}>
              {(errMsg) => (
                <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2">
                  <span>{Icons.alert("w-4 h-4 text-rose-400")}</span>
                  <span>{errMsg()}</span>
                </div>
              )}
            </Show>

            {/* Unrecognized Provider Keys Warning */}
            <Show when={(importParsedConfigSignal.value?.unknownHosts?.length ?? 0) > 0 && !importParsedConfigSignal.value?.error}>
              <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-start gap-2">
                <span class="shrink-0 mt-0.5">{Icons.alert("w-4 h-4 text-amber-400")}</span>
                <span>
                  Skipped unrecognized provider key(s):{" "}
                  <span class="font-mono font-bold text-amber-300">
                    {importParsedConfigSignal.value?.unknownHosts?.join(", ")}
                  </span>
                </span>
              </div>
            </Show>

            {/* Interactive Host & Account Checklist */}
            <Show when={hostEntries().length > 0}>
              <div class="space-y-3 pt-2">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-slate-800">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-bold text-slate-200 uppercase tracking-wider">
                      Select Hosts to Import
                    </span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      {totalSelectedAccounts()} of {importParsedConfigSignal.value?.totalAccounts ?? 0}{" "}
                      accounts chosen
                    </span>
                  </div>
                  <div class="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => selectAllImport(true)}
                      class="text-indigo-400 hover:text-indigo-300 font-semibold"
                    >
                      Select All
                    </button>
                    <span class="text-slate-600">·</span>
                    <button
                      type="button"
                      onClick={() => selectAllImport(false)}
                      class="text-slate-400 hover:text-slate-300 font-semibold"
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                {/* Providers & Accounts Tree List */}
                <div class="space-y-2">
                  <For each={hostEntries()}>
                    {(h) => {
                      const meta = getHostMeta(h.key);
                      const isHostChecked = () => !!importSelectedHostsSignal.value[h.key];
                      const accSelection = () => importSelectedAccountsSignal.value[h.key] || {};
                      const isExpanded = () => !!expandedHosts()[h.key];
                      const accountsCount = () => h.accounts?.length || 0;
                      const selectedCount = () =>
                        Object.values(accSelection()).filter(Boolean).length;

                      return (
                        <div
                          class={`rounded-xl border transition-all ${
                            isHostChecked()
                              ? "bg-slate-900/80 border-slate-700/80"
                              : "bg-slate-900/30 border-slate-800/60 opacity-60"
                          }`}
                        >
                          {/* Provider Header Row */}
                          <div class="flex items-center justify-between p-3">
                            <label class="flex items-center gap-3 cursor-pointer select-none min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={isHostChecked()}
                                onChange={(e) => toggleImportHost(h.key, e.currentTarget.checked)}
                                class="w-4 h-4 rounded text-indigo-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer shrink-0"
                              />
                              <span class="shrink-0 flex items-center text-slate-300">
                                {typeof meta?.icon === "function"
                                  ? meta.icon("w-4 h-4")
                                  : getHostIcon(h.key, "w-4 h-4")}
                              </span>
                              <div class="min-w-0">
                                <span class="text-xs font-bold text-white">
                                  {meta?.label || h.key}
                                </span>
                                <span class="text-[10px] text-slate-400 ml-2">
                                  ({selectedCount()}/{accountsCount()} accounts)
                                </span>
                              </div>
                            </label>

                            <button
                              type="button"
                              onClick={() => toggleExpand(h.key)}
                              class="px-2 py-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors shrink-0 inline-flex items-center gap-1"
                            >
                              <span>{isExpanded() ? "Hide Accounts" : "View Accounts"}</span>
                              <span>
                                {isExpanded()
                                  ? Icons.chevronUp("w-3 h-3")
                                  : Icons.chevronDown("w-3 h-3")}
                              </span>
                            </button>
                          </div>

                          {/* Sub-Accounts List (Expandable) */}
                          <Show when={isExpanded()}>
                            <div class="px-3 pb-3 pt-1 border-t border-slate-800/80 space-y-1.5 bg-slate-950/40 rounded-b-xl">
                              <For each={h.accounts}>
                                {(acc) => {
                                  const isAccChecked = () =>
                                    isHostChecked() && !!accSelection()[acc.title];
                                  return (
                                    <label class="flex items-center justify-between p-2 rounded-lg hover:bg-slate-800/50 cursor-pointer select-none text-xs">
                                      <div class="flex items-center gap-2.5 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={isAccChecked()}
                                          onChange={(e) =>
                                            toggleImportAccount(
                                              h.key,
                                              acc.title,
                                              e.currentTarget.checked
                                            )
                                          }
                                          class="w-3.5 h-3.5 rounded text-indigo-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer shrink-0"
                                        />
                                        <span class="font-semibold text-slate-200 truncate">
                                          {acc.title}
                                        </span>
                                      </div>
                                      <span class="text-[10px] text-slate-500 font-mono shrink-0 ml-2">
                                        {acc.username ||
                                          acc.host ||
                                          acc.email ||
                                          (acc.api_key ? "API Key Configured" : "")}
                                      </span>
                                    </label>
                                  );
                                }}
                              </For>
                            </div>
                          </Show>
                        </div>
                      );
                    }}
                  </For>
                </div>

                {/* Import Strategy Options */}
                <div class="pt-2 border-t border-slate-800 space-y-2">
                  <span class="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Import Strategy
                  </span>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label
                      class={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-all ${
                        importModeSignal.value === "merge"
                          ? "bg-indigo-950/20 border-indigo-500/40 text-white"
                          : "bg-slate-900/60 border-slate-800/80 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="importMode"
                        value="merge"
                        checked={importModeSignal.value === "merge"}
                        onChange={() => {
                          importModeSignal.value = "merge";
                        }}
                        class="mt-0.5 text-indigo-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer shrink-0"
                      />
                      <div>
                        <div class="text-xs font-bold text-white flex items-center gap-1.5">
                          <span class="flex items-center gap-1">
                            {Icons.zap("w-3.5 h-3.5 text-amber-400")} Merge &amp; Update
                          </span>
                          <span class="text-[9px] px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-normal">
                            Recommended
                          </span>
                        </div>
                        <div class="text-[10px] text-slate-400 mt-0.5">
                          Adds new accounts and updates existing accounts matching title. Existing
                          accounts not in the file are preserved.
                        </div>
                      </div>
                    </label>

                    <label
                      class={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-all ${
                        importModeSignal.value === "replace"
                          ? "bg-rose-950/20 border-rose-500/40 text-white"
                          : "bg-slate-900/60 border-slate-800/80 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="importMode"
                        value="replace"
                        checked={importModeSignal.value === "replace"}
                        onChange={() => {
                          importModeSignal.value = "replace";
                        }}
                        class="mt-0.5 text-rose-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer shrink-0"
                      />
                      <div>
                        <div class="text-xs font-bold text-white flex items-center gap-1">
                          {Icons.refresh("w-3.5 h-3.5 text-rose-400")} Replace Selected
                        </div>
                        <div class="text-[10px] text-slate-400 mt-0.5">
                          Replaces all accounts under the selected host providers with the imported
                          accounts.
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            </Show>
          </div>

          {/* Footer Actions */}
          <div class="flex items-center justify-between gap-3 pt-3 border-t border-slate-800 shrink-0">
            <button
              type="button"
              onClick={closeImportModal}
              class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={importingLoadingSignal.value || totalSelectedAccounts() === 0}
              onClick={() => void applyImportConfig()}
              class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all disabled:opacity-40 flex items-center gap-2"
            >
              <Show
                when={importingLoadingSignal.value}
                fallback={
                  <>
                    <span>{Icons.download("w-3.5 h-3.5")}</span>
                    <span>
                      Import {totalSelectedAccounts()} Selected{" "}
                      {totalSelectedAccounts() === 1 ? "Account" : "Accounts"}
                    </span>
                  </>
                }
              >
                <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                  <circle
                    class="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    stroke-width="4"
                  />
                  <path
                    class="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                <span>Importing...</span>
              </Show>
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
