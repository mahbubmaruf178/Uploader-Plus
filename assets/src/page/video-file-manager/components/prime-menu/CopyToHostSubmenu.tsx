import { For, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { RemoteItem } from "../../helpers";
import type { CloudAccountEntry } from "../../signals";
import type { MenuLayout } from "./usePrimeMenuKeys";

function TargetHostRow(props: { acc: CloudAccountEntry; onSelect: () => void }): JSX.Element {
  return (
    <div role="menuitem" class="pr-cm-item" onClick={(e) => { e.stopPropagation(); props.onSelect(); }}>
      <span class="pr-cm-item-icon inline-flex">
        {typeof props.acc.emoji === "function" ? props.acc.emoji("w-3.5 h-3.5") : Icons.cloud("w-3.5 h-3.5")}
      </span>
      <span class="pr-cm-item-label" style="overflow:hidden;text-overflow:ellipsis;">
        {props.acc.title || props.acc.label} <span style="color:#64748b;font-size:11px;">({props.acc.serviceName})</span>
      </span>
    </div>
  );
}

export function CopyToHostSubmenu(props: {
  item: RemoteItem;
  accounts: CloudAccountEntry[];
  layout: MenuLayout;
  onCopyToHost?: (item: RemoteItem, acc: CloudAccountEntry) => void;
  onClose: () => void;
}): JSX.Element {
  const posCls = () =>
    `${props.layout.flipSubmenuLeft ? "pr-cm-submenu-left" : ""} ${props.layout.flipSubmenuUp ? "pr-cm-submenu-up" : ""}`;
  return (
    <div role="menu" aria-label="Copy to Host submenu" class={`pr-cm-submenu ${posCls()}`} style="max-height:280px;overflow-y:auto;min-width:225px;" onClick={(e) => e.stopPropagation()}>
      <div class="pr-cm-group-label">Target Host Account</div>
      <For each={props.accounts}>
        {(acc) => <TargetHostRow acc={acc} onSelect={() => { props.onCopyToHost?.(props.item, acc); props.onClose(); }} />}
      </For>
    </div>
  );
}
