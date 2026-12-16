import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

interface UploadTriggerProps {
  open: boolean;
  providerCount: number;
  triggerRef: (el: HTMLButtonElement) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onToggle: () => void;
}

export function UploadTrigger(props: UploadTriggerProps): JSX.Element {
  return (
    <div class="p-1.5">
      <button
        ref={props.triggerRef}
        type="button"
        onMouseEnter={() => props.onMouseEnter()}
        onMouseLeave={() => props.onMouseLeave()}
        onClick={(e) => {
          e.stopPropagation();
          props.onToggle();
        }}
        aria-haspopup="menu"
        aria-expanded={props.open}
        class={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-between gap-2 cursor-pointer ${
          props.open
            ? "bg-indigo-500/20 text-white"
            : "text-emerald-300 hover:bg-indigo-500/15 hover:text-white"
        }`}
      >
        <span class="flex items-center gap-2.5 min-w-0">
          <span class="inline-flex shrink-0">
            {Icons.cloudUpload("w-3.5 h-3.5 text-emerald-400")}
          </span>
          <span class="truncate">Upload to Host</span>
        </span>
        <span class="flex items-center gap-1.5 shrink-0">
          <span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            {props.providerCount}
          </span>
          <svg
            class="w-3.5 h-3.5 text-slate-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M9 5l7 7-7 7"
            />
          </svg>
        </span>
      </button>
    </div>
  );
}
