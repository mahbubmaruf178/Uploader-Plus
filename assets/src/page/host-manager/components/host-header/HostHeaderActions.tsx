import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { fetchHosts, loadingSignal, openAddModal, openExportModal, openImportModal } from "../../signals";

function RefreshHostsButton(): JSX.Element {
  return (
    <button
      onClick={() => void fetchHosts()}
      class="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-all shadow-sm cursor-pointer"
      title="Refresh Host Configuration"
    >
      <svg class={`w-4 h-4 ${loadingSignal.value ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
      </svg>
    </button>
  );
}

function SecondaryHeaderButton(props: { onClick: () => void; title: string; label: string; icon: JSX.Element }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => props.onClick()}
      class="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-200 font-semibold text-xs transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
      title={props.title}
    >
      <span class="inline-flex">{props.icon}</span>
      <span class="hidden sm:inline">{props.label}</span>
    </button>
  );
}

export function HostHeaderActions(): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
      <RefreshHostsButton />
      <SecondaryHeaderButton onClick={openImportModal} title="Import Host Configuration" label="Import" icon={Icons.cloudDownload("w-3.5 h-3.5")} />
      <SecondaryHeaderButton onClick={openExportModal} title="Export Host Configuration" label="Export" icon={Icons.cloudUpload("w-3.5 h-3.5")} />
      <button
        onClick={() => openAddModal()}
        class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-2 cursor-pointer"
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        Add New Account
      </button>
    </div>
  );
}
