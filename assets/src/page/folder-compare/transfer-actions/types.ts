import type { Accessor, Setter } from "solid-js";
import type { DiffRow, PaneSource } from "../diff";
import type { BreadcrumbNode } from "../persistence";
import type { AccountOption, ActiveTransferBanner, PaneSide } from "../types";
import type { RecursiveSyncModalConfig } from "../components/RecursiveSyncModal";

export type TransferDirection = "ltr" | "rtl";

export interface BatchCancelRef {
  canceled: boolean;
}

export interface TransferStateAccess {
  leftSource: Accessor<PaneSource>;
  rightSource: Accessor<PaneSource>;
  leftAbsPath: Accessor<string>;
  rightAbsPath: Accessor<string>;
  currentFolder: (side: PaneSide) => BreadcrumbNode;
  diffRows: Accessor<DiffRow[]>;
  selectedKeys: Accessor<Set<string>>;
  setSelectedKeys: Setter<Set<string>>;
  setBusyRowKey: Setter<string | null>;
  banner: Accessor<ActiveTransferBanner | null>;
  setBanner: Setter<ActiveTransferBanner | null>;
  cloudAccountOptions: Accessor<AccountOption[]>;
  setSyncModalConfig: Setter<RecursiveSyncModalConfig | null>;
  loadPane: (side: PaneSide, noCache?: boolean) => Promise<void>;
  refreshBoth: (noCache?: boolean) => void;
  scheduleDelayedRefresh: (fn: () => void, delayMs?: number) => void;
  showToast: (text: string, kind?: "ok" | "error" | "info") => void;
}
