import { For, Show, createMemo, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  loadingSignal,
  searchQuerySignal,
  categoryFilterSignal,
  toastSignal,
  fetchHosts,
  openAddModal,
  openExportModal,
  openImportModal,
  getServicesList,
  type HostCategoryFilter,
} from "../signals";

export function HostHeader(): JSX.Element {
  const services = createMemo(() => getServicesList());
  const totalAccounts = createMemo(() =>
    services().reduce((acc, s) => acc + (s.upload ? s.upload.length : 0), 0)
  );
  const categoryTabs = createMemo<{ id: HostCategoryFilter; label: string; count: number }[]>(() => {
    const list = services();
    return [
      { id: "all", label: "All Hosts", count: list.length },
      {
        id: "configured",
        label: "Configured",
        count: list.filter((s) => (s.upload?.length || 0) > 0).length,
      },
      {
        id: "cloud",
        label: "Cloud Drives",
        count: list.filter((s) => s.category === "cloud").length,
      },
      {
        id: "s3",
        label: "S3 Compatible",
        count: list.filter((s) => s.category === "s3").length,
      },
      {
        id: "video",
        label: "Video Hosts",
        count: list.filter((s) => s.category === "video").length,
      },
      {
        id: "network",
        label: "FTP & CDN",
        count: list.filter((s) => s.category === "network").length,
      },
    ];
  });

  return (
    <div class="space-y-5 sm:space-y-6">
      {/* Page Header */}
      <div class="flex flex-col md:flex-row md:items-center justify-between pb-4 sm:pb-6 border-b border-slate-800 gap-3 sm:gap-4">
        <div>
          <div class="flex items-center gap-2.5">
            <span class="inline-flex">{Icons.settings("w-6 h-6 text-indigo-400")}</span>
            <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">Host Manager</h1>
          </div>
          <p class="text-xs sm:text-sm text-slate-400 mt-1">
            Configure and manage cloud drives, S3-compatible providers, video hosts &amp; API keys
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            onClick={() => void fetchHosts()}
            class="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-all shadow-sm cursor-pointer"
            title="Refresh Host Configuration"
          >
            <svg
              class={`w-4 h-4 ${loadingSignal.value ? "animate-spin" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => openImportModal()}
            class="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-200 font-semibold text-xs transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            title="Import Host Configuration"
          >
            <span class="inline-flex">{Icons.cloudDownload("w-3.5 h-3.5")}</span>
            <span class="hidden sm:inline">Import</span>
          </button>

          <button
            type="button"
            onClick={() => openExportModal()}
            class="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-200 font-semibold text-xs transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            title="Export Host Configuration"
          >
            <span class="inline-flex">{Icons.cloudUpload("w-3.5 h-3.5")}</span>
            <span class="hidden sm:inline">Export</span>
          </button>

          <button
            onClick={() => openAddModal()}
            class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-2 cursor-pointer"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M12 4v16m8-8H4"
              />
            </svg>
            Add New Account
          </button>
        </div>
      </div>

      {/* Toast Alert Banner */}
      <Show when={toastSignal.value}>
        {(toast) => (
          <div
            class={`p-4 rounded-xl border flex items-center justify-between shadow-lg transition-all animate-fadeIn ${
              toast().type === "error"
                ? "bg-rose-500/10 border-rose-500/20 text-rose-300"
                : "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
            }`}
          >
            <div class="flex items-center gap-3 text-xs font-semibold">
              <span class="inline-flex">
                {toast().type === "error"
                  ? Icons.alertTriangle("w-4 h-4")
                  : Icons.checkCircle("w-4 h-4")}
              </span>
              <span>{toast().message}</span>
            </div>
            <button
              onClick={() => {
                toastSignal.value = null;
              }}
              class="opacity-60 hover:opacity-100 text-xs p-1 cursor-pointer"
            >
              {Icons.close("w-3.5 h-3.5")}
            </button>
          </div>
        )}
      </Show>

      {/* Top Summary Metrics Grid */}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-lg flex items-center justify-between">
          <div>
            <span class="text-xs font-semibold text-slate-400">Total Services</span>
            <h3 class="text-xl font-bold text-white mt-1">{services().length} Providers</h3>
          </div>
          <div class="h-10 w-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold">
            {Icons.globe("w-5 h-5")}
          </div>
        </div>

        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-lg flex items-center justify-between">
          <div>
            <span class="text-xs font-semibold text-slate-400">Configured Accounts</span>
            <h3 class="text-xl font-bold text-white mt-1">{totalAccounts()} Accounts</h3>
          </div>
          <div class="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center font-bold">
            {Icons.key("w-5 h-5")}
          </div>
        </div>
      </div>

      {/* Search Bar & Category Filter */}
      <div class="space-y-3">
        <div class="relative">
          <input
            type="text"
            placeholder="Search hosts or accounts (e.g. Google Drive, Wasabi, MinIO, Proton, Qiniu, IDrive)..."
            value={searchQuerySignal.value}
            onInput={(e) => {
              searchQuerySignal.value = e.currentTarget.value;
            }}
            class="w-full py-2.5 pl-10 pr-4 rounded-xl bg-[#0D1424] border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all shadow-sm"
          />
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-xs pointer-events-none">
            {Icons.search("w-3.5 h-3.5")}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <For each={categoryTabs()}>
            {(tab) => {
              const active = () => categoryFilterSignal.value === tab.id;
              return (
                <button
                  type="button"
                  onClick={() => {
                    categoryFilterSignal.value = tab.id;
                  }}
                  class={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    active()
                      ? "bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/20"
                      : "bg-[#0D1424] text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    class={`text-[10px] px-1.5 py-0.5 rounded-md ${
                      active() ? "bg-white/20 text-white" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            }}
          </For>
        </div>
      </div>
    </div>
  );
}
