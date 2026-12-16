import { OFFSET_Y, VIEWPORT_PAD, type TooltipState } from "./types";

export function findTooltipTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null;
  const el = node.closest<HTMLElement>("[title], [data-tooltip]");
  if (!el) return null;
  const explicit = el.getAttribute("data-tooltip")?.trim();
  const native = el.getAttribute("title")?.trim();
  return explicit || native ? el : null;
}

export function readTooltipAttributes(el: HTMLElement): { text: string; native: string | null } {
  const explicit = el.getAttribute("data-tooltip")?.trim();
  const native = el.getAttribute("title")?.trim() || null;
  return { text: explicit || native || "", native };
}

export function computeTooltipState(
  el: HTMLElement,
  text: string,
  tipRef?: HTMLDivElement
): TooltipState | null {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const tipW = tipRef ? tipRef.offsetWidth : Math.min(280, Math.max(80, text.length * 6.8 + 24));
  const tipH = tipRef ? tipRef.offsetHeight : 32;
  const targetCenterX = rect.left + rect.width / 2;

  let placement: "top" | "bottom" = "top";
  let top = rect.top - tipH - OFFSET_Y;
  if (top < VIEWPORT_PAD) {
    const belowTop = rect.bottom + OFFSET_Y;
    if (belowTop + tipH <= vh - VIEWPORT_PAD || rect.top < vh - rect.bottom) {
      placement = "bottom";
      top = Math.min(vh - tipH - VIEWPORT_PAD, belowTop);
    } else top = VIEWPORT_PAD;
  }

  const left = Math.max(VIEWPORT_PAD, Math.min(targetCenterX - tipW / 2, vw - tipW - VIEWPORT_PAD));
  const arrowLeft = Math.max(12, Math.min(tipW - 12, targetCenterX - left));
  return { text, left, top, arrowLeft, placement };
}
