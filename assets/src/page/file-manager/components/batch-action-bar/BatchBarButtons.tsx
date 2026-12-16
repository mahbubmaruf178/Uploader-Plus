import { Show, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes } from "../../helpers";
import { actions, fileStore, type LocalFileEntry } from "../../signals";
import {
  copySelectedFileToCloud,
  getCopyButtonTitle,
  triggerBatchHostUpload,
} from "./batchActions";
import { HostUploadMenu } from "./HostUploadMenu";

export function BatchSelectionBadge(props: { count: number }): JSX.Element {
  return (
    <div class="flex items-center gap-2 pr-3 border-r border-slate-700/80">
      <span class="w-6 h-6 rounded-full bg-indigo-600 text-white font-mono font-bold flex items-center justify-center text-[11px]">
        {props.count}
      </span>
      <div class="flex flex-col">
        <span class="font-bold text-slate-200">Selected</span>
        <span class="text-[10px] text-slate-400 font-mono">
          {formatBytes(fileStore.selectedTotalSize.value)}
        </span>
      </div>
    </div>
  );
}

function BatchUploadDropdown(props: { files: LocalFileEntry[] }): JSX.Element {
  const [showHostMenu, setShowHostMenu] = createSignal(false);
  const handleSelect = (providerId: string, accountTitle: string) => {
    setShowHostMenu(false);
    triggerBatchHostUpload(props.files, providerId, accountTitle);
  };

  return (
    <div class="relative">
      <button
        onClick={() => setShowHostMenu((v) => !v)}
        disabled={props.files.length === 0}
        class="px-3.5 py-2 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
      >
        <span class="inline-flex">{Icons.cloudUpload("w-3.5 h-3.5")}</span>
        <span>Upload to Host</span>
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <Show when={showHostMenu()}>
        <HostUploadMenu onSelect={handleSelect} />
      </Show>
    </div>
  );
}

function ClearSelectionButton(): JSX.Element {
  return (
    <button
      onClick={actions.clearSelection}
      title="Deselect all"
      class="p-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
      </svg>
    </button>
  );
}

export function BatchBarButtons(props: { count: number; files: LocalFileEntry[] }): JSX.Element {
  return (
    <div class="flex items-center gap-2">
      <button
        onClick={() => copySelectedFileToCloud(props.files)}
        disabled={props.files.length !== 1}
        class="px-3.5 py-2 rounded-xl font-bold bg-indigo-500/15 hover:bg-indigo-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-indigo-300 border border-indigo-500/30 transition-all flex items-center gap-1.5 cursor-pointer"
        title={getCopyButtonTitle(props.files.length)}
      >
        <span class="inline-flex">{Icons.copy("w-3.5 h-3.5")}</span>
        <span>Copy to Cloud</span>
      </button>
      <BatchUploadDropdown files={props.files} />
      <button
        onClick={() => actions.openModal("batchDelete")}
        class="px-3.5 py-2 rounded-xl font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
      >
        <span class="inline-flex">{Icons.trash("w-3.5 h-3.5")}</span>
        <span>Delete ({props.count})</span>
      </button>
      <ClearSelectionButton />
    </div>
  );
}
