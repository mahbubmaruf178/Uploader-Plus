import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";

export function CopyActionButton(props: {
  copied: boolean;
  label: string;
  copiedLabel: string;
  onClick: () => void;
  class?: string;
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={props.onClick}
      class={props.class || "text-xs text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1"}
    >
      <Show
        when={props.copied}
        fallback={<span class="flex items-center gap-1">{Icons.copy("w-3 h-3")} {props.label}</span>}
      >
        <span class="flex items-center gap-1 text-emerald-400">{Icons.check("w-3 h-3")} {props.copiedLabel}</span>
      </Show>
    </button>
  );
}
