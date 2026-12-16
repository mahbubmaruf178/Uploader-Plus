import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { LocalFileEntry } from "../../signals";
import { transferToCloudClipboard } from "./menuActions";

interface CloudClipboardSectionProps {
  item: LocalFileEntry;
}

export function CloudClipboardSection(props: CloudClipboardSectionProps): JSX.Element {
  return (
    <div class="p-1.5 space-y-0.5">
      <button
        type="button"
        class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold text-indigo-300 hover:bg-indigo-500/20 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
        onClick={() => transferToCloudClipboard(props.item, "copy")}
      >
        <span class="flex items-center gap-2.5">
          <span class="inline-flex">{Icons.copy("w-3.5 h-3.5 text-indigo-400")}</span>
          <span>Copy to Cloud Host</span>
        </span>
        <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
          Paste in Cloud
        </span>
      </button>
      <button
        type="button"
        class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
        onClick={() => transferToCloudClipboard(props.item, "cut")}
      >
        <span class="flex items-center gap-2.5">
          <span class="inline-flex">{Icons.scissors("w-3.5 h-3.5 text-amber-400")}</span>
          <span>Cut (Move to Cloud Host)</span>
        </span>
      </button>
    </div>
  );
}
