import { For, Show, type JSX } from "solid-js";
import type { RemoteFolderOption } from "./types";

interface DestinationFolderPickerProps {
  folderID: string;
  folders: RemoteFolderOption[];
  loading: boolean;
  disabled: boolean;
  onChange: (val: string) => void;
}

function FolderStatusLabel(props: { loading: boolean; count: number }): JSX.Element {
  return (
    <span class="text-[10px] font-mono text-slate-400">
      {props.loading
        ? "Scanning folders..."
        : props.count > 0
          ? `${props.count} folder(s) found`
          : "Root folder (/)"}
    </span>
  );
}

function FolderSelectDropdown(props: DestinationFolderPickerProps): JSX.Element {
  return (
    <select
      value={props.folderID}
      onChange={(e) => props.onChange(e.currentTarget.value)}
      disabled={props.disabled || props.loading}
      class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 outline-none cursor-pointer font-medium"
    >
      <option value="" selected={props.folderID === ""}>Root Directory (/)</option>
      <For each={props.folders}>
        {(f) => <option value={f.id} selected={props.folderID === f.id}>{f.name}</option>}
      </For>
    </select>
  );
}

export function DestinationFolderPicker(props: DestinationFolderPickerProps): JSX.Element {
  return (
    <div class="bg-slate-800/50 p-3 rounded-xl border border-slate-750 space-y-2">
      <div class="flex items-center justify-between">
        <label class="text-[11px] font-semibold text-slate-400 block">Destination Folder</label>
        <FolderStatusLabel loading={props.loading} count={props.folders.length} />
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Show when={props.folders.length > 0}>
          <FolderSelectDropdown {...props} />
        </Show>
        <div class={props.folders.length > 0 ? "" : "sm:col-span-2"}>
          <input
            type="text"
            placeholder="Or enter custom Folder ID / Code / Path"
            value={props.folderID}
            onInput={(e) => props.onChange(e.currentTarget.value)}
            disabled={props.disabled}
            class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 outline-none font-mono"
          />
        </div>
      </div>
      <p class="text-[10px] text-slate-500">
        Pick a folder from the dropdown, enter a folder ID, or leave blank to upload to the root directory.
      </p>
    </div>
  );
}
