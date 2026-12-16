export interface MenuPosition {
  left: number;
  top: number;
}

const getViewport = () => ({
  vw: typeof window !== "undefined" ? window.innerWidth : 1024,
  vh: typeof window !== "undefined" ? window.innerHeight : 768,
});

export const computeMenuPosition = (
  x: number,
  y: number,
  el?: HTMLElement
): MenuPosition => {
  const { vw, vh } = getViewport();
  const rectW = el ? el.offsetWidth : 260;
  const rectH = el ? el.offsetHeight : 340;
  return {
    left: Math.max(10, Math.min(x, vw - rectW - 12)),
    top: Math.max(10, Math.min(y, vh - rectH - 12)),
  };
};

export const computeSubmenuPosition = (
  trigger?: HTMLElement,
  parent?: HTMLElement,
  submenu?: HTMLElement
): MenuPosition | null => {
  if (!trigger && !parent) return null;
  const { vw, vh } = getViewport();
  const pRect = parent?.getBoundingClientRect();
  const tRect = trigger?.getBoundingClientRect() ?? pRect;
  if (!tRect) return null;

  const subW = submenu ? submenu.offsetWidth : 256;
  const subH = submenu ? submenu.offsetHeight : 320;
  const rightEdge = pRect ? pRect.right : tRect.right;
  const leftEdge = pRect ? pRect.left : tRect.left;

  // Prefer opening to the right; flip to the left if it would overflow viewport
  let nextLeft = rightEdge + 6;
  if (nextLeft + subW > vw - 10) {
    const flippedLeft = leftEdge - subW - 6;
    nextLeft = flippedLeft >= 10 ? flippedLeft : Math.max(10, vw - subW - 10);
  }
  const nextTop = Math.max(10, Math.min(tRect.top - 6, vh - subH - 12));
  return { left: nextLeft, top: nextTop };
};
