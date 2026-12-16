import { Show, type JSX } from "solid-js";
import type { RemoteItem } from "../../helpers";
import { IconChevron } from "../../icons";
import type { CloudAccountEntry } from "../../signals";
import { CopyToHostSubmenu } from "./CopyToHostSubmenu";
import { ShareSubmenu } from "./ShareSubmenu";
import type { MenuAction, MenuEntry } from "./types";
import type { MenuLayout } from "./usePrimeMenuKeys";

interface PrimeMenuEntryProps {
  entry: MenuEntry;
  item: RemoteItem;
  hostname: string;
  otherAccounts: CloudAccountEntry[];
  layout: MenuLayout;
  focused: boolean;
  activeSubmenu: "share" | "copy_to_host" | null;
  onHover: (sub: "share" | "copy_to_host" | null) => void;
  onCopyToHost?: (item: RemoteItem, acc: CloudAccountEntry) => void;
  onShareAction: (mode: "link" | "embed" | "id" | "open", item: RemoteItem) => void;
  onClose: () => void;
}

function ActionSubmenus(props: {
  action: MenuAction;
  item: RemoteItem;
  hostname: string;
  otherAccounts: CloudAccountEntry[];
  layout: MenuLayout;
  subOpen: boolean;
  onCopyToHost?: (item: RemoteItem, acc: CloudAccountEntry) => void;
  onShareAction: (mode: "link" | "embed" | "id" | "open", item: RemoteItem) => void;
  onClose: () => void;
}): JSX.Element {
  return (
    <>
      <Show when={props.action.submenuType === "copy_to_host" && props.subOpen}>
        <CopyToHostSubmenu item={props.item} accounts={props.otherAccounts} layout={props.layout} onCopyToHost={props.onCopyToHost} onClose={props.onClose} />
      </Show>
      <Show when={props.action.submenuType === "share" && props.subOpen}>
        <ShareSubmenu hostname={props.hostname} item={props.item} layout={props.layout} onShareAction={props.onShareAction} onClose={props.onClose} />
      </Show>
    </>
  );
}

function PrimeMenuActionRow(props: Omit<PrimeMenuEntryProps, "entry"> & { action: MenuAction }): JSX.Element {
  const subOpen = () => Boolean(props.action.hasSubmenu && props.activeSubmenu === props.action.submenuType);
  const cls = () =>
    `pr-cm-item ${props.action.danger ? "pr-cm-item-danger" : ""} ${
      props.action.disabled ? "pr-cm-item-disabled" : ""
    } ${props.focused ? "pr-cm-item-focused" : ""}`;
  return (
    <div
      role="menuitem"
      tabIndex={-1}
      aria-disabled={props.action.disabled ? "true" : "false"}
      aria-haspopup={props.action.hasSubmenu ? "true" : undefined}
      aria-expanded={props.action.hasSubmenu ? (subOpen() ? "true" : "false") : undefined}
      class={cls()}
      onMouseEnter={() => props.onHover(props.action.hasSubmenu && props.action.submenuType ? props.action.submenuType : null)}
      onClick={(e) => { e.stopPropagation(); if (!props.action.disabled) props.action.run(); }}
    >
      <span class="pr-cm-item-icon">{props.action.icon()}</span>
      <span class="pr-cm-item-label">{props.action.label}</span>
      <Show when={props.action.hasSubmenu}><span class="pr-cm-submenu-arrow"><IconChevron /></span></Show>
      <ActionSubmenus action={props.action} item={props.item} hostname={props.hostname} otherAccounts={props.otherAccounts} layout={props.layout} subOpen={subOpen()} onCopyToHost={props.onCopyToHost} onShareAction={props.onShareAction} onClose={props.onClose} />
    </div>
  );
}

export function PrimeMenuRow(props: PrimeMenuEntryProps): JSX.Element {
  return (
    <Show when={props.entry.kind === "action"} fallback={<div role="separator" class="pr-cm-separator" />}>
      <PrimeMenuActionRow {...props} action={props.entry as MenuAction} />
    </Show>
  );
}
