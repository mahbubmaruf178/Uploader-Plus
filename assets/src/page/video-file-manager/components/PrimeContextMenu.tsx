import { Show, createMemo, type JSX } from "solid-js";
import { PrimeMenuPanel } from "./prime-menu/PrimeMenuPanel";
import type { ContextMenuState, PrimeContextMenuProps } from "./prime-menu/types";

export type { ContextMenuState, PrimeContextMenuProps };

export default function PrimeContextMenu(props: PrimeContextMenuProps): JSX.Element {
  const item = createMemo(() => props.menuState?.item || null);
  return (
    <Show when={item()}>
      {(it) => <PrimeMenuPanel parentProps={props} item={it()} />}
    </Show>
  );
}
