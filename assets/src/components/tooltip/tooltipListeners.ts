import { findTooltipTarget } from "./positionTooltip";
import type { TooltipController } from "./useTooltipController";

function pruneDetachedActive(ctrl: TooltipController): void {
  const active = ctrl.getActiveEl();
  if (active && !active.isConnected) ctrl.hide(false);
}

function createPointerHandlers(ctrl: TooltipController) {
  const onPointerOver = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    pruneDetachedActive(ctrl);
    const target = findTooltipTarget(e.target);
    if (target) ctrl.activate(target, false);
    else if (ctrl.getActiveEl()) ctrl.hide(true);
  };
  const onPointerOut = (e: PointerEvent) => {
    const active = ctrl.getActiveEl();
    if (!active) return;
    if (!active.isConnected) { ctrl.hide(false); return; }
    const next = e.relatedTarget instanceof Node ? e.relatedTarget : null;
    if (next && active.contains(next)) return;
    const nextTarget = findTooltipTarget(next);
    if (nextTarget) ctrl.activate(nextTarget, true);
    else ctrl.hide(true);
  };
  return { onPointerOver, onPointerOut };
}

function createOtherHandlers(ctrl: TooltipController) {
  const onFocusIn = (e: FocusEvent) => {
    pruneDetachedActive(ctrl);
    const target = findTooltipTarget(e.target);
    if (!target) return;
    try {
      if (!target.matches(":focus-visible")) return;
    } catch {
      return;
    }
    ctrl.activate(target, false);
  };
  const onHide = () => ctrl.hide(false);
  const onScroll = () => { if (ctrl.getActiveEl() || ctrl.tip()) ctrl.hide(false); };
  const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") ctrl.hide(false); };
  return { onFocusIn, onHide, onScroll, onKeyDown };
}

export function attachTooltipListeners(ctrl: TooltipController): () => void {
  const ptr = createPointerHandlers(ctrl);
  const oth = createOtherHandlers(ctrl);
  document.addEventListener("pointerover", ptr.onPointerOver, true);
  document.addEventListener("pointerout", ptr.onPointerOut, true);
  document.addEventListener("pointerdown", oth.onHide, true);
  document.addEventListener("focusin", oth.onFocusIn, true);
  document.addEventListener("focusout", oth.onHide, true);
  document.addEventListener("scroll", oth.onScroll, true);
  document.addEventListener("keydown", oth.onKeyDown, true);
  window.addEventListener("blur", oth.onHide);
  window.addEventListener("resize", oth.onHide);
  return () => {
    ctrl.hide(false);
    document.removeEventListener("pointerover", ptr.onPointerOver, true);
    document.removeEventListener("pointerout", ptr.onPointerOut, true);
    document.removeEventListener("pointerdown", oth.onHide, true);
    document.removeEventListener("focusin", oth.onFocusIn, true);
    document.removeEventListener("focusout", oth.onHide, true);
    document.removeEventListener("scroll", oth.onScroll, true);
    document.removeEventListener("keydown", oth.onKeyDown, true);
    window.removeEventListener("blur", oth.onHide);
    window.removeEventListener("resize", oth.onHide);
  };
}
