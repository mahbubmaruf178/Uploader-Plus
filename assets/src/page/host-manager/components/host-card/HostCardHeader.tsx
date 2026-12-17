import type { JSX } from "solid-js";
import { getHostIcon } from "@/components/Icons";
import { openAddModal, type HostServiceItem } from "../../signals";

function HostHeaderInfo(props: { service: HostServiceItem }): JSX.Element {
  const badgeColor = () => props.service.badge || "bg-cyan-500/10 text-cyan-400 border-cyan-500/20";
  const iconEl = () =>
    typeof props.service.icon === "function"
      ? props.service.icon("w-5 h-5")
      : getHostIcon(props.service.key, "w-5 h-5", props.service.s3ProviderId);
  return (
    <div class="flex items-center gap-3">
      <div class="h-10 w-10 rounded-xl bg-slate-900/90 border border-slate-700/70 flex items-center justify-center shadow-inner">
        {iconEl()}
      </div>
      <div>
        <div class="flex items-center gap-2">
          <h2 class="text-lg font-bold text-white">{props.service.name}</h2>
          <span class={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border ${badgeColor()}`}>
            {props.service.badgeLabel || props.service.key}
          </span>
        </div>
        <p class="text-xs font-mono text-slate-500 mt-0.5 truncate max-w-[300px]" title={props.service.upload_url}>
          {props.service.upload_url}
        </p>
      </div>
    </div>
  );
}

export function HostCardHeader(props: { service: HostServiceItem }): JSX.Element {
  return (
    <div class="p-5 bg-slate-900/60 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <HostHeaderInfo service={props.service} />
      <button
        onClick={() => openAddModal(props.service.key, props.service.s3ProviderId)}
        class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-all flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
      >
        <span>+ Add {props.service.name} Key</span>
      </button>
    </div>
  );
}
