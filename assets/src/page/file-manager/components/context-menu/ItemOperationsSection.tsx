import { Show, type JSX } from "solid-js";
import { fileStore, type LocalFileEntry } from "../../signals";
import { MenuIcons } from "./MenuIcons";
import {
  deleteMenuItem,
  downloadMenuItem,
  renameMenuItem,
  toggleFileDetails,
} from "./menuActions";

interface ItemOperationsSectionProps {
  item: LocalFileEntry;
}

export function ItemOperationsSection(props: ItemOperationsSectionProps): JSX.Element {
  const isFile = () => props.item.type !== "folder";
  const isDetailsOpen = () => fileStore.selectedFile.value?.name === props.item.name;

  return (
    <div class="p-1.5 space-y-0.5">
      <Show when={isFile()}>
        <button
          type="button"
          class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-indigo-300 hover:bg-indigo-500/15 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
          onClick={() => toggleFileDetails(props.item)}
        >
          <span class="flex items-center gap-2.5">
            {MenuIcons.info()}
            <span>{isDetailsOpen() ? "Hide Details" : "Show Details"}</span>
          </span>
          <span class="text-[10px] font-mono text-indigo-400/70">Info</span>
        </button>

        <button
          type="button"
          class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
          onClick={() => downloadMenuItem(props.item)}
        >
          <span class="flex items-center gap-2.5">
            {MenuIcons.download()}
            <span>Download File</span>
          </span>
        </button>
      </Show>

      <button
        type="button"
        class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
        onClick={() => renameMenuItem(props.item)}
      >
        <span class="flex items-center gap-2.5">
          {MenuIcons.rename()}
          <span>Rename</span>
        </span>
        <span class="text-[10px] font-mono text-slate-500">F2</span>
      </button>

      <button
        type="button"
        class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
        onClick={() => deleteMenuItem(props.item)}
      >
        <span class="flex items-center gap-2.5">
          {MenuIcons.trash()}
          <span>Delete</span>
        </span>
        <span class="text-[10px] font-mono text-rose-400/60">Del</span>
      </button>
    </div>
  );
}
