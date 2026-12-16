import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes, getFileFormatIcon } from "../../helpers";
import type { LocalFileEntry } from "../../signals";

interface MenuHeaderProps {
  item: LocalFileEntry;
  ext: string;
}

export function MenuHeader(props: MenuHeaderProps): JSX.Element {
  return (
    <div class="px-3.5 py-2.5 bg-slate-900/70 border-b border-slate-800/90 flex items-center gap-2.5">
      <div class="w-8 h-8 rounded-lg bg-slate-800/90 border border-slate-700/70 flex items-center justify-center shrink-0">
        {props.item.type === "folder"
          ? Icons.folderOpen("w-4 h-4 text-amber-400")
          : getFileFormatIcon(props.ext, "w-4 h-4")}
      </div>
      <div class="min-w-0 flex-1">
        <div class="text-slate-100 text-xs font-bold truncate" title={props.item.name}>
          {props.item.name}
        </div>
        <div class="flex items-center gap-1.5 mt-0.5">
          <span class="text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
            {props.ext}
          </span>
          <Show when={props.item.type !== "folder"}>
            <span class="text-slate-400 text-[10px] font-mono">
              {formatBytes(props.item.size)}
            </span>
          </Show>
        </div>
      </div>
    </div>
  );
}
