export interface TooltipState {
  text: string;
  left: number;
  top: number;
  arrowLeft: number;
  placement: "top" | "bottom";
}

export const SHOW_DELAY_MS = 150;
export const WARM_WINDOW_MS = 280;
export const VIEWPORT_PAD = 10;
export const OFFSET_Y = 9;
