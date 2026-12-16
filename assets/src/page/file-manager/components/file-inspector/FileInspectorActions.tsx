import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { actions, fileStore, type LocalFileEntry } from "../../signals";

function DownloadButton(props: { onClick: () => void }): JSX.Element {
  return (
    <button
      onClick={props.onClick}
      class="w-full px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
        />
      </svg>
      <span>Download to Computer</span>
    </button>
  );
}

function ProviderUploadGrid(props: { file: LocalFileEntry }): JSX.Element {
  return (
    <div class="grid grid-cols-2 gap-2">
      <For each={fileStore.configuredProviders.value}>
        {(provider) => (
          <button
            onClick={() => actions.openHostUpload(props.file, provider.id)}
            class={`px-3 py-2 ${provider.btnClass} text-xs font-bold rounded-xl border transition-all flex items-center justify-center gap-1.5 cursor-pointer`}
          >
            <span class="inline-flex">
              {typeof provider.icon === "function" ? provider.icon("w-3.5 h-3.5") : provider.icon}
            </span>
            <span class="truncate">{provider.label}</span>
          </button>
        )}
      </For>
      <Show when={fileStore.configuredProviders.value.length > 1}>
        <button
          onClick={() => actions.openHostUpload(props.file, "all")}
          class="px-3 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-bold rounded-xl border border-amber-500/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span class="inline-flex">{Icons.cloudUpload("w-3.5 h-3.5")}</span>
          <span class="truncate">All Configured</span>
        </button>
      </Show>
    </div>
  );
}

export function FileInspectorActions(props: { file: LocalFileEntry }): JSX.Element {
  return (
    <div class="space-y-2.5">
      <span class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
        Actions
      </span>
      <DownloadButton onClick={() => actions.downloadItem(props.file)} />
      <ProviderUploadGrid file={props.file} />
      <div class="grid grid-cols-2 gap-2 pt-1">
        <button
          onClick={() => actions.openModal("rename", props.file)}
          class="px-4 py-2 bg-slate-800 hover:bg-slate-700/80 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-all cursor-pointer"
        >
          Rename
        </button>
        <button
          onClick={() => actions.openModal("delete", props.file)}
          class="px-4 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-bold rounded-xl border border-rose-500/20 transition-all cursor-pointer"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
