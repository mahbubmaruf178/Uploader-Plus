import type { JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import {
  metricsComputed,
  checkingLinksSignal,
  showAddModalSignal,
  errorSignal,
  fetchLocalFiles,
  refreshAllUploads,
  handleClearFinished,
  handleCheckLinksBatch,
} from "../signals";

export default function TopHeader(): JSX.Element {
  const openNewUploadModal = () => {
    errorSignal.value = null;
    void fetchLocalFiles();
    showAddModalSignal.value = true;
  };

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 pb-3 sm:pb-4 border-b border-slate-800 flex flex-col md:flex-row gap-3 sm:gap-4 justify-between items-start md:items-center flex-none">
      <div>
        <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
          <span>Host Upload Manager</span>
          <span class="px-2 py-0.5 rounded-full text-xs font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            {metricsComputed.value.total}
          </span>
        </h1>
        <p class="text-xs sm:text-sm text-slate-400 mt-0.5">
          Streaming Video Uploads & Automation Pipeline Queue
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={openNewUploadModal}
          class="px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <span class="inline-flex">{Icons.plus("w-3.5 h-3.5")}</span>
          <span>New Upload</span>
        </button>
        <button
          type="button"
          onClick={() => void handleCheckLinksBatch()}
          disabled={checkingLinksSignal.value}
          class="px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          title="Check uploaded links for expired/deleted files"
        >
          <span class="inline-flex">{Icons.shield("w-3.5 h-3.5")}</span>
          <span>{checkingLinksSignal.value ? "Checking Links..." : "Check Links"}</span>
        </button>
        <button
          onClick={() => refreshAllUploads()}
          class="px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-900 border border-slate-800 hover:bg-slate-800 transition-all flex items-center gap-1.5 cursor-pointer"
          title="Refresh Uploads"
        >
          <span class="inline-flex">{Icons.refresh("w-3.5 h-3.5")}</span>
          <span>Refresh</span>
        </button>
        <button
          onClick={() => void handleClearFinished()}
          class="px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800 hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <span class="inline-flex">{Icons.clear("w-3.5 h-3.5")}</span>
          <span>Clear Finished</span>
        </button>
        <A
          href="/automotion"
          class="px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-semibold text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <span class="inline-flex">{Icons.settings("w-3.5 h-3.5")}</span>
          <span>AutoMotion Config</span>
        </A>
      </div>
    </div>
  );
}
