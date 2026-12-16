import { For, Show, type JSX } from "solid-js";
import type { CompareStrategy } from "../../diff";
import type { DeleteMode, RecursiveSyncAccountOption, SyncMode } from "./types";

interface DestFolderCardProps {
  cloudAccounts: RecursiveSyncAccountOption[];
  accountVal: string;
  folderId: string;
  syncMode: SyncMode;
  compareMode: CompareStrategy;
  deleteMode: DeleteMode;
  onAccountChange: (val: string) => void;
  onFolderIdChange: (val: string) => void;
  onSyncModeChange: (val: SyncMode) => void;
  onCompareModeChange: (val: CompareStrategy) => void;
  onDeleteModeChange: (val: DeleteMode) => void;
}

export function DestFolderCard(props: DestFolderCardProps): JSX.Element {
  return (
    <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
      <div class="font-bold text-emerald-300 uppercase text-[10px] tracking-wider">
        Destination Cloud Folder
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

      <input
        type="text"
        value={props.folderId}
        onInput={(e) => props.onFolderIdChange(e.currentTarget.value)}
        placeholder="Destination Parent Folder ID (empty = root)"
        class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-white"
      />

      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Sync Mode</label>
          <select
            value={props.syncMode}
            onChange={(e) => props.onSyncModeChange(e.currentTarget.value as SyncMode)}
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
          >
            <option value="copy">Copy New Only (Safe)</option>
            <option value="sync">Sync Mirror (Delete Extra)</option>
            <option value="move">Move (Delete Source)</option>
          </select>
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Compare Policy
          </label>
          <select
            value={props.compareMode}
            onChange={(e) => props.onCompareModeChange(e.currentTarget.value as CompareStrategy)}
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
          >
            <option value="size_mtime">Size &amp; ModTime</option>
            <option value="size_only">Size Only</option>
            <option value="ignore_existing">Skip Existing</option>
            <option value="update_newer">Skip Newer on Dest</option>
          </select>
        </div>
      </div>

      <Show when={props.syncMode === "sync"}>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Delete Timing
          </label>
          <select
            value={props.deleteMode}
            onChange={(e) => props.onDeleteModeChange(e.currentTarget.value as DeleteMode)}
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
          >
            <option value="after">Delete After Transfers (Safe)</option>
            <option value="during">Delete During Transfers</option>
            <option value="before">Delete Before Transfers</option>
          </select>
        </div>
      </Show>
    </div>
  );
}
