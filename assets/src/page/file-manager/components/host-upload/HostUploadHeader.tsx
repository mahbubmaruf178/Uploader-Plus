import type { JSX } from "solid-js";
import { formatBytes } from "../../helpers";
import { actions, type LocalFileEntry } from "../../signals";

interface HostUploadHeaderProps {
  item: LocalFileEntry;
  label: string;
  icon: ((cls?: string) => JSX.Element) | string;
}

export function HostUploadHeader(props: HostUploadHeaderProps): JSX.Element {
  return (
    <div class="px-6 py-4 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <span class="text-2xl inline-flex items-center text-indigo-400">
          {typeof props.icon === "function" ? props.icon("w-6 h-6") : null}
        </span>
        <div>
          <h3 class="font-bold text-slate-100 text-base">Upload to {props.label}</h3>
          <p class="text-xs text-slate-400 truncate max-w-md" title={props.item.name}>
            {props.item.name} ({formatBytes(props.item.size)})
          </p>
        </div>
      </div>
      <button
        onClick={actions.closeHostUpload}
        class="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-700/50 transition-colors cursor-pointer"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}
