import { Show, createSignal, onCleanup, onMount, type JSX } from "solid-js";

interface TooltipState {
  text: string;
  left: number;
  top: number;
  arrowLeft: number;
  placement: "top" | "bottom";
}

const SHOW_DELAY_MS = 150;
const WARM_WINDOW_MS = 280;
const VIEWPORT_PAD = 10;
const OFFSET_Y = 9;

export function TooltipHost(): JSX.Element {
  const [tip, setTip] = createSignal<TooltipState | null>(null);
  let tipRef: HTMLDivElement | undefined;
  let activeEl: HTMLElement | null = null;
  let stashedTitle: string | null = null;
  let showTimer: ReturnType<typeof setTimeout> | null = null;
  let lastHideAt = 0;

  const clearShowTimer = () => {
    if (showTimer !== null) {
      clearTimeout(showTimer);
      showTimer = null;
    }
  };

  const restoreActiveTitle = () => {
    if (activeEl && stashedTitle !== null) {
      if (!activeEl.hasAttribute("title")) {
        activeEl.setAttribute("title", stashedTitle);
      }
    }
    activeEl = null;
    stashedTitle = null;
  };

  const hide = (recordWarm = true) => {
    clearShowTimer();
    if (tip() !== null && recordWarm) {
      lastHideAt = Date.now();
    }
    restoreActiveTitle();
    setTip(null);
  };

  const positionFor = (el: HTMLElement, text: string) => {
    if (!el.isConnected) {
      hide(false);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      hide(false);
      return;
    }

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
      } else {
        top = VIEWPORT_PAD;
      }
    }

    const rawLeft = targetCenterX - tipW / 2;
    const left = Math.max(VIEWPORT_PAD, Math.min(rawLeft, vw - tipW - VIEWPORT_PAD));
    const arrowLeft = Math.max(12, Math.min(tipW - 12, targetCenterX - left));

    setTip({ text, left, top, arrowLeft, placement });
  };

  const findTooltipTarget = (node: EventTarget | null): HTMLElement | null => {
    if (!(node instanceof Element)) return null;
    const el = node.closest<HTMLElement>("[title], [data-tooltip]");
    if (!el) return null;
    const explicit = el.getAttribute("data-tooltip")?.trim();
    const native = el.getAttribute("title")?.trim();
    if (!explicit && !native) return null;
    return el;
  };

  const activate = (el: HTMLElement, immediate: boolean) => {
    if (el === activeEl) return;

    clearShowTimer();
    restoreActiveTitle();

    const explicit = el.getAttribute("data-tooltip")?.trim();
    const native = el.getAttribute("title")?.trim();
    const text = explicit || native || "";
    if (!text) {
      setTip(null);
      return;
    }

    activeEl = el;
    if (native) {
      stashedTitle = native;
      el.removeAttribute("title");
    }

    const showNow = () => {
      if (activeEl !== el) return;
      positionFor(el, text);
      queueMicrotask(() => {
        if (activeEl === el) {
          positionFor(el, text);
        }
      });
    };

    const isWarm = immediate || tip() !== null || Date.now() - lastHideAt <= WARM_WINDOW_MS;
    if (isWarm) {
      showNow();
    } else {
      showTimer = setTimeout(showNow, SHOW_DELAY_MS);
    }
  };

  onMount(() => {
    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const target = findTooltipTarget(e.target);
      if (target) {
        activate(target, false);
      } else if (activeEl) {
        hide(true);
      }
    };

    const onPointerOut = (e: PointerEvent) => {
      if (!activeEl) return;
      const next = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (next && activeEl.contains(next)) return;
      const nextTarget = findTooltipTarget(next);
      if (nextTarget) {
        activate(nextTarget, true);
      } else {
        hide(true);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = findTooltipTarget(e.target);
      if (!target) return;
      try {
        if (!target.matches(":focus-visible")) return;
      } catch {
        return;
      }
      activate(target, false);
    };

    const onFocusOut = () => hide(false);
    const onPointerDown = () => hide(false);
    const onScroll = () => {
      if (activeEl || tip()) hide(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide(false);
    };
    const onBlur = () => hide(false);

    document.addEventListener("pointerover", onPointerOver, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", onBlur);

    onCleanup(() => {
      hide(false);
      document.removeEventListener("pointerover", onPointerOver, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onBlur);
    });
  });

  return (
    <Show when={tip()}>
      {(current) => (
        <div
          ref={tipRef}
          role="tooltip"
          data-placement={current().placement}
          class="up-tooltip"
          style={`left:${current().left}px;top:${current().top}px;`}
        >
          <span class="up-tooltip-text">{current().text}</span>
          <span
            class="up-tooltip-arrow"
            style={`left:${current().arrowLeft}px;`}
            aria-hidden="true"
          />
        </div>
      )}
    </Show>
  );
}

export default TooltipHost;
