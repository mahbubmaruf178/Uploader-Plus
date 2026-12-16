import { For, Show, type JSX } from "solid-js";
import { selectAllExportHosts, selectedExportHostsSignal, type HostServiceItem } from "../../signals";
import { ExportServiceCard } from "./ExportServiceCard";

export interface ExportSelectionGridProps {
  services: HostServiceItem[];
  totalAccountsInSelected: number;
  allSelected: boolean;
}

export function ExportSelectionGrid(props: ExportSelectionGridProps): JSX.Element {
  return (
    <>
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-300">
          Select Providers to Export ({selectedExportHostsSignal.value.length} of{" "}
          {props.services.length} selected, {props.totalAccountsInSelected} accounts)
        </span>
        <button
          type="button"
          onClick={() => selectAllExportHosts(!props.allSelected)}
          class="text-xs text-indigo-400 hover:text-indigo-300 font-semibold"
        >
          {props.allSelected ? "Deselect All" : "Select All"}
        </button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <For each={props.services}>{(service) => <ExportServiceCard service={service} />}</For>
      </div>
      <Show when={props.services.length === 0}>
        <div class="p-6 text-center text-xs text-slate-500 bg-slate-900/40 rounded-xl border border-slate-800/60">
          No host accounts currently configured to export.
        </div>
      </Show>
    </>
  );
}
