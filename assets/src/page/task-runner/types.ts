export type RunMode = "watch" | "once";
export type SyncMode = "copy" | "sync" | "move";
export type CompareMode = "size_mtime" | "size_only" | "ignore_existing" | "update_newer";
export type DeleteMode = "never" | "after" | "during" | "before";

export interface LiveSyncProgress {
  phase: string;
  current_folder?: string;
  current_file?: string;
  active_transfers?: string[];
  checked_files: number;
  total_files: number;
  completed_files: number;
  updated_files: number;
  skipped_files: number;
  deleted_files: number;
  failed_files: number;
  bytes_transferred: number;
  total_bytes: number;
  speed_bps: number;
  percent: number;
}

export interface SyncTask {
  id: string;
  name: string;
  enabled: boolean;
  run_mode: "once" | "watch";
  interval_minutes: number;
  mode: SyncMode;
  compare_mode: CompareMode;
  delete_mode: DeleteMode;
  max_delete: number;
  transfers: number;
  checkers: number;
  max_retries: number;
  disable_retries?: boolean;
  include_globs?: string[];
  exclude_globs?: string[];
  create_empty_dirs?: boolean;
  src_hostname: string;
  src_title: string;
  src_folder_id: string;
  src_folder_name: string;
  dst_hostname: string;
  dst_title: string;
  dst_folder_id: string;
  status: "IDLE" | "RUNNING" | "COMPLETED" | "FAILED" | string;
  last_run_at?: string;
  next_run_at?: string;
  last_message?: string;
  last_error?: string;
  last_copied: number;
  last_updated: number;
  last_skipped: number;
  last_deleted: number;
  last_failed: number;
  total_runs: number;
  total_files_synced: number;
  created_at?: string;
  live_progress?: LiveSyncProgress | null;
}

export interface CloudAccountOption {
  key: string;
  hostname: string;
  title: string;
  label: string;
}

export interface RemoteFolderOption {
  id: string;
  name: string;
}

export interface TaskRunnerStats {
  total: number;
  watchers: number;
  running: number;
  syncedFiles: number;
}

export interface TaskToast {
  type: "ok" | "error";
  text: string;
}

export interface DryRunPlan {
  to_copy_count: number;
  to_update_count: number;
  skipped_files: number;
  to_delete_count: number;
  total_bytes: number;
  errors?: string[];
}

export interface DryRunState {
  taskId: string;
  summary: DryRunPlan;
}
