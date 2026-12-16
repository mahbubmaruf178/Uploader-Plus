import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import type { RemoteItem } from "../../helpers";
import { buildMenuActions } from "./buildMenuActions";
import type { MenuEntry, PrimeContextMenuProps } from "./types";

export interface MenuLayout {
  clampedX: number;
  clampedY: number;
  flipSubmenuLeft: boolean;
  flipSubmenuUp: boolean;
}

export function computeMenuLayout(x: number, y: number): MenuLayout {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const clampedX = Math.max(8, Math.min(x, vw - 228 - 12));
  const clampedY = Math.max(8, Math.min(y, vh - 368 - 12));
  return { clampedX, clampedY, flipSubmenuLeft: clampedX + 228 + 230 > vw, flipSubmenuUp: clampedY + 280 > vh };
}

function moveFocusIndex(nav: number[], delta: number, setFocus: (fn: (p: number) => number) => void): void {
  setFocus((prev) => nav[(nav.indexOf(prev) + delta + nav.length) % nav.length]);
}

function handlePrimeMenuKeyDown(
  e: KeyboardEvent,
  nav: number[],
  acts: MenuEntry[],
  focusIdx: number,
  activeSubmenu: "share" | "copy_to_host" | null,
  setFocusIdx: (fn: (p: number) => number) => void,
  setActiveSubmenu: (s: "share" | "copy_to_host" | null) => void,
  onClose: () => void
): void {
  if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
  if (e.key === "ArrowDown" && nav.length > 0) { e.preventDefault(); moveFocusIndex(nav, 1, setFocusIdx); return; }
  if (e.key === "ArrowUp" && nav.length > 0) { e.preventDefault(); moveFocusIndex(nav, -1, setFocusIdx); return; }
  const cur = acts[focusIdx];
  if (e.key === "ArrowRight" && cur?.kind === "action" && cur.hasSubmenu && cur.submenuType) {
    e.preventDefault(); setActiveSubmenu(cur.submenuType);
  } else if (e.key === "ArrowLeft" && activeSubmenu) {
    e.preventDefault(); setActiveSubmenu(null);
  } else if ((e.key === "Enter" || e.key === " ") && focusIdx >= 0 && cur?.kind === "action" && !cur.disabled) {
    e.preventDefault(); cur.run();
  }
}

export function usePrimeMenuState(props: PrimeContextMenuProps, item: () => RemoteItem | null) {
  const [focusIdx, setFocusIdx] = createSignal(-1);
  const [activeSubmenu, setActiveSubmenu] = createSignal<"share" | "copy_to_host" | null>(null);
  const otherAccounts = createMemo(() =>
    (props.accounts || []).filter((a) => !(a.hostname === props.hostname && (a.title || "") === (props.accountTitle || "")))
  );
  const actions = createMemo(() => buildMenuActions(props, item(), otherAccounts().length, setActiveSubmenu));
  const nav = createMemo(() => actions().map((a, i) => (a.kind === "action" && !a.disabled ? i : -1)).filter((i) => i !== -1));
  const layout = createMemo(() => computeMenuLayout(props.menuState?.x ?? 0, props.menuState?.y ?? 0));

  createEffect(() => {
    if (!item()) { setFocusIdx(-1); setActiveSubmenu(null); return; }
    const listener = (e: KeyboardEvent) =>
      handlePrimeMenuKeyDown(e, nav(), actions(), focusIdx(), activeSubmenu(), setFocusIdx, setActiveSubmenu, () => props.onClose());
    window.addEventListener("keydown", listener);
    onCleanup(() => window.removeEventListener("keydown", listener));
  });
  return { focusIdx, setFocusIdx, activeSubmenu, setActiveSubmenu, otherAccounts, actions, layout };
}
