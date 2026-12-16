import type { RemoteItem } from "../../helpers";
import type { CloudAccountEntry } from "../../signals";

export interface SyncPlanAction {
  action: "copy" | "update" | "skip" | "delete" | "mkdir" | "rmdir" | string;
  rel_path: string;
  size?: number;
  reason?: string;
}

export interface DryRunSummary {
  mode: string;
  compare_mode: string;
  delete_mode: string;
  dry_run: boolean;
  checked_files: number;
  to_copy_count: number;
  to_update_count: number;
  to_delete_count: number;
  skipped_files: number;
  total_bytes: number;
  planned_actions?: SyncPlanAction[];
  errors?: string[];
}

export interface FolderSyncModalProps {
  srcFolder: RemoteItem;
  srcHostname: string;
  srcAccountTitle: string;
  accounts: CloudAccountEntry[];
  initialTargetAccount?: CloudAccountEntry | null;
  onClose: () => void;
  onStarted: (taskId: string, label: string) => void;
  onSaved?: (msg: string) => void;
}

export const ACTION_BADGE: Record<string, string> = {
  copy: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  update: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  skip: "bg-slate-700/40 text-slate-400 border-slate-700",
  delete: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  mkdir: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  rmdir: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

export const SYNC_MODE_OPTIONS = [
  { id: "copy" as const, label: "Copy", desc: "Copy new/changed only (no delete)" },
  { id: "sync" as const, label: "Sync (Mirror)", desc: "Mirror exact tree (safe delete-after)" },
  { id: "move" as const, label: "Move", desc: "Copy then delete verified source" },
];
