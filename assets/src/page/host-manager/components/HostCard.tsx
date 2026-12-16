import { For, Show, createMemo, type JSX } from "solid-js";
import { openAddModal, searchQuerySignal, type HostServiceItem } from "../signals";
import { filterServiceUploads } from "./host-card/filterUploads";
import { HostAccountCard } from "./host-card/HostAccountCard";
import { HostCardHeader } from "./host-card/HostCardHeader";

export interface HostCardProps {
  service: HostServiceItem;
}

function EmptyHostFallback(props: { service: HostServiceItem }): JSX.Element {
  return (
    <div class="py-8 text-center border border-dashed border-slate-800 rounded-xl bg-slate-950/20">
      <p class="text-xs text-slate-500">No accounts configured for {props.service.name}</p>
      <button
        onClick={() => openAddModal(props.service.key, props.service.s3ProviderId)}
        class="mt-2 text-xs font-bold text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
      >
        + Add your first {props.service.name} account
      </button>
    </div>
  );
}

export function HostCard(props: HostCardProps): JSX.Element {
  const filtered = createMemo(() => filterServiceUploads(props.service, searchQuerySignal.value));
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
      <HostCardHeader service={props.service} />
      <div class="p-5">
        <Show when={filtered().length > 0} fallback={<EmptyHostFallback service={props.service} />}>
          <div class="grid grid-cols-1 gap-4">
            <For each={filtered()}>
              {(account) => <HostAccountCard serviceKey={props.service.key} account={account} />}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}
