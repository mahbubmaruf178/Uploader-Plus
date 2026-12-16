import type { PaneSource } from "./diff";

export type PaneSide = "left" | "right";

export interface AccountOption {
  value: string;
  label: string;
  source: PaneSource;
}

export interface ActiveTransferBanner {
  kind: "sync" | "batch";
  taskId?: string;
  label: string;
  detail: string;
  percent: number;
  speedBps?: number;
  done: number;
  total: number;
}

export interface ToastMessage {
  text: string;
  kind: "ok" | "error" | "info";
}
