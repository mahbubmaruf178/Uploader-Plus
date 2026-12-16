import type { JSX } from "solid-js";
import { MenuIcons } from "./MenuIcons";
import { openNewFolderModal, refreshExplorer } from "./menuActions";

export function DirectoryActionsSection(): JSX.Element {
  return (
    <div class="p-1.5 space-y-0.5">
      <button
        type="button"
        class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center gap-2.5 cursor-pointer"
        onClick={openNewFolderModal}
      >
        {MenuIcons.plus()}
        <span>New Folder</span>
      </button>
      <button
        type="button"
        class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center gap-2.5 cursor-pointer"
        onClick={refreshExplorer}
      >
        {MenuIcons.refresh()}
        <span>Refresh</span>
      </button>
    </div>
  );
}
