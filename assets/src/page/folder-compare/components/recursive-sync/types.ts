import type { CompareStrategy, PaneSource } from "../../diff";
import type { BreadcrumbNode } from "../../persistence";

export interface RemoteFolderOption {
  id: string;
  name: string;
}

export interface SyncDryRunAction {
  action: string;
  rel_path: string;
  size?: number;
  reason?: string;
}

export interface SyncDryRunSummary {
  to_copy_count: number;
  to_update_count: number;
  skipped_files: number;
  to_delete_count: number;
  total_bytes: number;
  planned_actions?: SyncDryRunAction[];
}

export interface RecursiveSyncAccountOption {
  value: string;
  label: string;
  source: PaneSource;
}

export interface RecursiveSyncModalConfig {
  direction: "ltr" | "rtl";
  srcAccountVal: string;
  srcFolderId: string;
  srcFolderName: string;
  dstAccountVal: string;
  dstFolderId: string;
  dstCurrentFolder: BreadcrumbNode;
}

export interface RecursiveSyncBanner {
  kind: "sync";
  taskId: string;
  label: string;
  detail: string;
  percent: number;
  done: number;
  total: number;
}

export interface RecursiveSyncModalProps {
  config: RecursiveSyncModalConfig;
  cloudAccounts: RecursiveSyncAccountOption[];
  onClose: () => void;
  onSyncStarted: (banner: RecursiveSyncBanner) => void;
  onToast: (text: string, kind?: "ok" | "error" | "info") => void;
}

export type SyncMode = "copy" | "sync" | "move";
export type DeleteMode = "never" | "after" | "during" | "before";

export interface BuildSyncPayloadInput {
  cloudAccounts: RecursiveSyncAccountOption[];
  srcAccountVal: string;
  dstAccountVal: string;
  srcFolderId: string;
  srcFolderName: string;
  dstFolderId: string;
  dstCurrentFolder: BreadcrumbNode;
  syncMode: SyncMode;
  compareMode: CompareStrategy;
  deleteMode: DeleteMode;
  maxDelete: number;
  transfers: number;
  checkers: number;
  maxRetries: number;
  createEmptyDirs: boolean;
  includeGlobs: string;
  excludeGlobs: string;
  dryRun: boolean;
}
