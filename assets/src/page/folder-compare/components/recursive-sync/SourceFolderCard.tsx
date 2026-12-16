import { For, Show, type JSX } from "solid-js";
import { SourceFolderPicker } from "./SourceFolderPicker";
import type { RecursiveSyncAccountOption, RemoteFolderOption } from "./types";

interface SourceFolderCardProps {
  cloudAccounts: RecursiveSyncAccountOption[];
  accountVal: string;
  folderId: string;
  folderName: string;
  showPicker: boolean;
  browsing: boolean;
  pickerStack: RemoteFolderOption[];
  folders: RemoteFolderOption[];
  onAccountChange: (val: string) => void;
  onFolderIdChange: (val: string) => void;
  onFolderNameChange: (val: string) => void;
  onLoadFolders: (targetFolderId?: string, nextStack?: RemoteFolderOption[]) => void;
  onSelectFolder: (folder: RemoteFolderOption) => void;
  onClosePicker: () => void;
}

export function SourceFolderCard(props: SourceFolderCardProps): JSX.Element {
  return (
    <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
      <div class="font-bold text-indigo-300 uppercase text-[10px] tracking-wider">
        Source Cloud Folder
      </div>
      <select
        value={props.accountVal}
        onChange={(e) => props.onAccountChange(e.currentTarget.value)}
        class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
      >
        <For each={props.cloudAccounts}>
          {(opt) => (
            <option value={opt.value} selected={opt.value === props.accountVal}>
              {opt.label}
            </option>
          )}
        </For>
      </select>

      <div class="flex items-center gap-2">
        <input
          type="text"
          value={props.folderId}
          onInput={(e) => props.onFolderIdChange(e.currentTarget.value)}
          placeholder="Source Folder ID (empty = root)"
          class="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-white"
        />
        <button
          type="button"
          onClick={() => props.onLoadFolders(props.folderId.trim(), [])}
          disabled={props.browsing}
          class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 font-bold shrink-0 cursor-pointer"
        >
          {props.browsing ? "Loading..." : "Pick Folder"}
        </button>
      </div>

      <Show when={props.showPicker}>
        <SourceFolderPicker
          browsing={props.browsing}
          stack={props.pickerStack}
          folders={props.folders}
          onLoadFolders={props.onLoadFolders}
          onSelectFolder={props.onSelectFolder}
          onClose={props.onClosePicker}
        />
      </Show>

      <input
        type="text"
        value={props.folderName}
        onInput={(e) => props.onFolderNameChange(e.currentTarget.value)}
        placeholder="Subfolder Name to create on destination (optional)"
        class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
      />
    </div>
  );
}
