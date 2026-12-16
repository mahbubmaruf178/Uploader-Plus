import type { JSX } from "solid-js";
import type { HostAccount } from "@/types/app";
import { testingItemsSignal, toggleVisibility, visibleKeysSignal } from "../../signals";
import { HostAccountCredentials } from "./HostAccountCredentials";
import { HostAccountRowHeader } from "./HostAccountRowHeader";

export function HostAccountCard(props: { serviceKey: string; account: HostAccount }): JSX.Element {
  const itemKey = () => `${props.serviceKey}-${props.account.title}`;
  return (
    <div class="p-4 rounded-xl bg-slate-950/60 border border-slate-850 hover:border-slate-750 transition-all flex flex-col justify-between space-y-4">
      <HostAccountRowHeader
        serviceKey={props.serviceKey}
        account={props.account}
        isTesting={!!testingItemsSignal.value[itemKey()]}
      />
      <HostAccountCredentials
        serviceKey={props.serviceKey}
        account={props.account}
        visible={!!visibleKeysSignal.value[itemKey()]}
        onToggle={() => toggleVisibility(itemKey())}
      />
    </div>
  );
}
