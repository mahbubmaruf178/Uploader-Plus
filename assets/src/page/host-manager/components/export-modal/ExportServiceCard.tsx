import type { JSX } from "solid-js";
import { getHostIcon } from "@/components/Icons";
import { selectedExportHostsSignal, toggleExportHost, type HostServiceItem } from "../../signals";

function renderServiceIcon(service: HostServiceItem): JSX.Element {
  return typeof service.icon === "function"
    ? service.icon("w-4 h-4")
    : getHostIcon(service.key, "w-4 h-4");
}

export function ExportServiceCard(props: { service: HostServiceItem }): JSX.Element {
  const isChecked = () => selectedExportHostsSignal.value.includes(props.service.key);
  const count = () => (props.service.upload ? props.service.upload.length : 0);
  const tone = () =>
    isChecked()
      ? "bg-indigo-950/20 border-indigo-500/40 text-white"
      : "bg-slate-900/60 border-slate-800/80 text-slate-400 hover:border-slate-700";

  return (
    <label class={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer select-none ${tone()}`}>
      <div class="flex items-center gap-2.5 min-w-0">
        <input
          type="checkbox"
          checked={isChecked()}
          onChange={() => toggleExportHost(props.service.key)}
          class="w-4 h-4 rounded text-indigo-600 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer"
        />
        <span class="shrink-0 flex items-center text-slate-300">{renderServiceIcon(props.service)}</span>
        <span class="text-xs font-semibold truncate">{props.service.name}</span>
      </div>
      <span class={`text-[10px] px-2 py-0.5 rounded-md font-bold uppercase shrink-0 ${props.service.badge || "bg-slate-800 text-slate-400"}`}>
        {count()} {count() === 1 ? "acc" : "accs"}
      </span>
    </label>
  );
}
