import { For, type JSX } from "solid-js";
import type { RemoteItem } from "../../helpers";
import { PrimeMenuRow } from "./PrimeMenuRow";
import type { MenuEntry, PrimeContextMenuProps } from "./types";
import { usePrimeMenuState } from "./usePrimeMenuKeys";

function MenuRowItem(props: {
  entry: MenuEntry;
  idx: number;
  item: RemoteItem;
  parentProps: PrimeContextMenuProps;
  menu: ReturnType<typeof usePrimeMenuState>;
}): JSX.Element {
  return (
    <PrimeMenuRow
      entry={props.entry}
      item={props.item}
      hostname={props.parentProps.hostname}
      otherAccounts={props.menu.otherAccounts()}
      layout={props.menu.layout()}
      focused={props.menu.focusIdx() === props.idx}
      activeSubmenu={props.menu.activeSubmenu()}
      onHover={(sub) => { props.menu.setFocusIdx(props.idx); props.menu.setActiveSubmenu(sub); }}
      onCopyToHost={props.parentProps.onCopyToHost}
      onShareAction={props.parentProps.onShareAction}
      onClose={props.parentProps.onClose}
    />
  );
}

export function PrimeMenuPanel(props: { parentProps: PrimeContextMenuProps; item: RemoteItem }): JSX.Element {
  const menu = usePrimeMenuState(props.parentProps, () => props.item);
  return (
    <div
      role="menu"
      aria-label="Context Menu"
      class="pr-cm-root"
      style={`left:${menu.layout().clampedX}px;top:${menu.layout().clampedY}px;`}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div class="pr-cm-group-label">Edit</div>
      <For each={menu.actions()}>
        {(act, idx) => <MenuRowItem entry={act} idx={idx()} item={props.item} parentProps={props.parentProps} menu={menu} />}
      </For>
    </div>
  );
}
