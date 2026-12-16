import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { getHostBadgeMeta } from "../helpers";

export interface HostBadgeProps {
  hostname?: string;
  accountTitle?: string;
  folderLabel?: string;
}

export default function HostBadge(props: HostBadgeProps): JSX.Element {
  const meta = () => getHostBadgeMeta(props.hostname);

  return (
    <div class="whitespace-nowrap">
      <span
        class={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5 ${meta().cls}`}
      >
        <span class="inline-flex">{meta().icon("w-3.5 h-3.5")}</span>
        <span>{meta().label}</span>
      </span>
      <Show when={props.accountTitle}>
        <div
          class="text-[10px] text-slate-400 mt-0.5 font-medium truncate max-w-[150px]"
          title={props.accountTitle}
        >
          {props.accountTitle}
        </div>
      </Show>
      <Show when={props.folderLabel}>
        <div
          class="text-[10px] text-slate-500 mt-0.5 inline-flex items-center gap-1 truncate max-w-[150px]"
          title={`Destination folder: ${props.folderLabel}`}
        >
          {Icons.folder("w-3 h-3 text-slate-500 shrink-0")}
          <span class="truncate">{props.folderLabel}</span>
        </div>
      </Show>
    </div>
  );
}
