import { createSignal } from "solid-js";
import { computeTooltipState, readTooltipAttributes } from "./positionTooltip";
import { SHOW_DELAY_MS, WARM_WINDOW_MS, type TooltipState } from "./types";

interface TooltipContext {
  tip: () => TooltipState | null;
  setTip: (v: TooltipState | null) => void;
  tipRef?: HTMLDivElement;
  activeEl: HTMLElement | null;
  stashedTitle: string | null;
  showTimer: ReturnType<typeof setTimeout> | null;
  lastHideAt: number;
}

function clearContextTimer(ctx: TooltipContext): void {
  if (ctx.showTimer !== null) {
    clearTimeout(ctx.showTimer);
    ctx.showTimer = null;
  }
}

function restoreStashedTitle(ctx: TooltipContext): void {
  const el = ctx.activeEl;
  const title = ctx.stashedTitle;
  ctx.activeEl = null;
  ctx.stashedTitle = null;
  if (el && title !== null && el.isConnected && !el.hasAttribute("title")) {
    el.setAttribute("title", title);
  }
}

function hideTooltip(ctx: TooltipContext, recordWarm = true): void {
  clearContextTimer(ctx);
  if (ctx.tip() !== null && recordWarm) ctx.lastHideAt = Date.now();
  restoreStashedTitle(ctx);
  ctx.activeEl = null;
  ctx.setTip(null);
}

function positionTooltipFor(ctx: TooltipContext, el: HTMLElement, text: string): void {
  if (!el.isConnected) {
    hideTooltip(ctx, false);
    return;
  }
  const next = computeTooltipState(el, text, ctx.tipRef);
  if (!next) hideTooltip(ctx, false);
  else ctx.setTip(next);
}

function showTooltipNow(ctx: TooltipContext, el: HTMLElement, text: string): void {
  if (ctx.activeEl !== el || !el.isConnected) {
    if (ctx.activeEl && !ctx.activeEl.isConnected) hideTooltip(ctx, false);
    return;
  }
  positionTooltipFor(ctx, el, text);
  queueMicrotask(() => {
    if (ctx.activeEl === el && el.isConnected) positionTooltipFor(ctx, el, text);
    else if (ctx.activeEl && !ctx.activeEl.isConnected) hideTooltip(ctx, false);
  });
}

function activateTooltip(ctx: TooltipContext, el: HTMLElement, immediate: boolean): void {
  if (!el.isConnected) {
    if (ctx.activeEl) hideTooltip(ctx, false);
    return;
  }
  if (el === ctx.activeEl) return;

  clearContextTimer(ctx);
  restoreStashedTitle(ctx);
  const { text, native } = readTooltipAttributes(el);
  if (!text) {
    ctx.setTip(null);
    return;
  }
  ctx.activeEl = el;
  if (native) {
    ctx.stashedTitle = native;
    el.removeAttribute("title");
  }
  const isWarm = immediate || ctx.tip() !== null || Date.now() - ctx.lastHideAt <= WARM_WINDOW_MS;
  if (isWarm) showTooltipNow(ctx, el, text);
  else ctx.showTimer = setTimeout(() => showTooltipNow(ctx, el, text), SHOW_DELAY_MS);
}

export function createTooltipController() {
  const [tip, setTip] = createSignal<TooltipState | null>(null);
  const ctx: TooltipContext = {
    tip, setTip, tipRef: undefined, activeEl: null, stashedTitle: null, showTimer: null, lastHideAt: 0,
  };
  return {
    tip,
    setTipRef: (el: HTMLDivElement | undefined) => { ctx.tipRef = el; },
    getActiveEl: () => ctx.activeEl,
    hide: (recordWarm = true) => hideTooltip(ctx, recordWarm),
    activate: (el: HTMLElement, immediate: boolean) => activateTooltip(ctx, el, immediate),
  };
}

export type TooltipController = ReturnType<typeof createTooltipController>;
