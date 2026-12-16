import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type JSX,
} from "solid-js";
import ws from "@/lib/ws";
import { Icons } from "@/components/Icons";
import { showAlert, showConfirm, showPrompt } from "@/lib/dialog";
import { getProviderBadge, getS3ProviderSpec } from "@/lib/providers";
import {
  canDownloadToLocal,
  canSyncFromSource,
} from "@/page/video-file-manager/helpers";
import {
  buildDiffRows,
  formatBytes,
  formatShortDate,
  isRowEligibleForCopy,
  normalizeCloudEntries,
  normalizeLocalEntries,
  type CompareStrategy,
  type DiffFilter,
  type DiffRow,
  type PaneEntry,
  type PaneSource,
} from "./diff";

interface AccountOption {
  value: string;
  label: string;
  source: PaneSource;
}

interface BreadcrumbNode {
  id: string;
  name: string;
}

interface RemoteFolderOption {
  id: string;
  name: string;
}

const parseGlobs = (raw: string): string[] =>
  raw
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

interface SyncDryRunSummary {
  to_copy_count: number;
  to_update_count: number;
  skipped_files: number;
  to_delete_count: number;
  total_bytes: number;
  planned_actions?: { action: string; rel_path: string; size?: number; reason?: string }[];
}

interface ActiveTransferBanner {
  kind: "sync" | "batch";
  taskId?: string;
  label: string;
  detail: string;
  percent: number;
  speedBps?: number;
  done: number;
  total: number;
}

const sourceToValue = (src: PaneSource): string =>
  src.kind === "local" ? "local" : `cloud:${src.hostname}:${src.title}`;

const FOLDER_COMPARE_STATE_KEY = "uploaderplus:folder-compare-state:v1";

interface PersistedCompareState {
  leftSource: PaneSource;
  leftStack: BreadcrumbNode[];
  rightSource: PaneSource;
  rightStack: BreadcrumbNode[];
  lockstep: boolean;
}

const sanitizeStack = (raw: unknown): BreadcrumbNode[] => {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [{ id: "", name: "Root" }];
  }
  const normalized: BreadcrumbNode[] = raw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === "object"))
    .map((item, idx) => ({
      id: typeof item.id === "string" ? item.id : "",
      name:
        typeof item.name === "string" && item.name.trim()
          ? item.name
          : idx === 0
            ? "Root"
            : "Folder",
    }));
  if (normalized.length === 0) {
    return [{ id: "", name: "Root" }];
  }
  if (normalized[0].id !== "") {
    return [{ id: "", name: "Root" }, ...normalized];
  }
  return normalized;
};

const sanitizeSource = (raw: unknown): PaneSource | null => {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, any>;
  if (obj.kind === "local") return { kind: "local" };
  if (
    obj.kind === "cloud" &&
    typeof obj.hostname === "string" &&
    obj.hostname.trim() !== "" &&
    typeof obj.title === "string" &&
    obj.title.trim() !== ""
  ) {
    return {
      kind: "cloud",
      hostname: obj.hostname,
      title: obj.title,
      ...(typeof obj.s3ProviderName === "string" && obj.s3ProviderName
        ? { s3ProviderName: obj.s3ProviderName }
        : {}),
    };
  }
  return null;
};

const loadPersistedState = (): PersistedCompareState | null => {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
      return null;
    }
    const raw = window.localStorage.getItem(FOLDER_COMPARE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedCompareState>;
    const leftSource = sanitizeSource(parsed.leftSource);
    const rightSource = sanitizeSource(parsed.rightSource);
    if (!leftSource || !rightSource) return null;
    return {
      leftSource,
      leftStack: sanitizeStack(parsed.leftStack),
      rightSource,
      rightStack: sanitizeStack(parsed.rightStack),
      lockstep: typeof parsed.lockstep === "boolean" ? parsed.lockstep : true,
    };
  } catch {
    return null;
  }
};

const savePersistedState = (state: PersistedCompareState): void => {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
      return;
    }
    window.localStorage.setItem(FOLDER_COMPARE_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
};

export function FolderComparePage(): JSX.Element {
  const initialPersisted = loadPersistedState();
  const hadPersistedState = Boolean(initialPersisted);

  // Available sources (Local + all configured Cloud accounts)
  const [accountOptions, setAccountOptions] = createSignal<AccountOption[]>([
    { value: "local", label: "Local Computer (Downloads Root)", source: { kind: "local" } },
  ]);

  // Left Pane State
  const [leftSource, setLeftSource] = createSignal<PaneSource>(
    initialPersisted?.leftSource ?? { kind: "local" }
  );
  const [leftStack, setLeftStack] = createSignal<BreadcrumbNode[]>(
    initialPersisted?.leftStack ?? [{ id: "", name: "Root" }]
  );
  const [leftAbsPath, setLeftAbsPath] = createSignal("");
  const [leftEntries, setLeftEntries] = createSignal<PaneEntry[]>([]);
  const [leftLoading, setLeftLoading] = createSignal(false);
  const [leftError, setLeftError] = createSignal<string | null>(null);

  // Right Pane State
  const [rightSource, setRightSource] = createSignal<PaneSource>(
    initialPersisted?.rightSource ?? { kind: "local" }
  );
  const [rightStack, setRightStack] = createSignal<BreadcrumbNode[]>(
    initialPersisted?.rightStack ?? [{ id: "", name: "Root" }]
  );
  const [rightAbsPath, setRightAbsPath] = createSignal("");
  const [rightEntries, setRightEntries] = createSignal<PaneEntry[]>([]);
  const [rightLoading, setRightLoading] = createSignal(false);
  const [rightError, setRightError] = createSignal<string | null>(null);

  // Compare Controls & Selection
  const [lockstep, setLockstep] = createSignal(initialPersisted?.lockstep ?? true);

  // Automatically persist Left/Right drives, folder breadcrumb paths & lockstep
  createEffect(() => {
    savePersistedState({
      leftSource: leftSource(),
      leftStack: leftStack(),
      rightSource: rightSource(),
      rightStack: rightStack(),
      lockstep: lockstep(),
    });
  });
  const [diffFilter, setDiffFilter] = createSignal<DiffFilter>("all");
  const [searchQuery, setSearchQuery] = createSignal("");
  const [selectedKeys, setSelectedKeys] = createSignal<Set<string>>(new Set());
  const [busyRowKey, setBusyRowKey] = createSignal<string | null>(null);
  const [toast, setToast] = createSignal<{ text: string; kind: "ok" | "error" | "info" } | null>(
    null
  );
  const [banner, setBanner] = createSignal<ActiveTransferBanner | null>(null);
  let batchCanceled = false;

  // Recursive Cloud Folder Sync Modal State (Cloud <-> Cloud with Dry-Run Preview)
  const [syncModalOpen, setSyncModalOpen] = createSignal(false);
  const [syncDirection, setSyncDirection] = createSignal<"ltr" | "rtl">("ltr");
  const [taskSrcAccountVal, setTaskSrcAccountVal] = createSignal("");
  const [taskSrcFolderId, setTaskSrcFolderId] = createSignal("");
  const [taskSrcFolderName, setTaskSrcFolderName] = createSignal("");
  const [taskDstAccountVal, setTaskDstAccountVal] = createSignal("");
  const [taskDstFolderId, setTaskDstFolderId] = createSignal("");
  const [syncMode, setSyncMode] = createSignal<"copy" | "sync" | "move">("copy");
  const [taskCompareMode, setTaskCompareMode] = createSignal<CompareStrategy>("size_mtime");
  const [taskDeleteMode, setTaskDeleteMode] = createSignal<
    "never" | "after" | "during" | "before"
  >("never");
  const [taskIncludeGlobs, setTaskIncludeGlobs] = createSignal("");
  const [taskExcludeGlobs, setTaskExcludeGlobs] = createSignal("*.tmp, *.part, .DS_Store");
  const [taskTransfers, setTaskTransfers] = createSignal(4);
  const [taskCheckers, setTaskCheckers] = createSignal(4);
  const [taskMaxRetries, setTaskMaxRetries] = createSignal(3);
  const [taskMaxDelete, setTaskMaxDelete] = createSignal(0);
  const [taskCreateEmptyDirs, setTaskCreateEmptyDirs] = createSignal(false);
  const [showSrcPicker, setShowSrcPicker] = createSignal(false);
  const [browsingSrcFolders, setBrowsingSrcFolders] = createSignal(false);
  const [srcPickerStack, setSrcPickerStack] = createSignal<RemoteFolderOption[]>([]);
  const [srcFolders, setSrcFolders] = createSignal<RemoteFolderOption[]>([]);
  const [dryRunLoading, setDryRunLoading] = createSignal(false);
  const [dryRunResult, setDryRunResult] = createSignal<SyncDryRunSummary | null>(null);
  const [dryRunError, setDryRunError] = createSignal<string | null>(null);

  const cloudAccountOptions = createMemo(() =>
    accountOptions().filter((o) => o.source.kind === "cloud")
  );

  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const showToast = (text: string, kind: "ok" | "error" | "info" = "ok") => {
    setToast({ text, kind });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(null), 4200);
  };

  const leftCurrentFolder = () => leftStack()[leftStack().length - 1] || { id: "", name: "Root" };
  const rightCurrentFolder = () => rightStack()[rightStack().length - 1] || { id: "", name: "Root" };

  const loadPane = async (side: "left" | "right", noCache = false) => {
    const src = side === "left" ? leftSource() : rightSource();
    const cur = side === "left" ? leftCurrentFolder() : rightCurrentFolder();
    const setLoading = side === "left" ? setLeftLoading : setRightLoading;
    const setErr = side === "left" ? setLeftError : setRightError;
    const setEntries = side === "left" ? setLeftEntries : setRightEntries;
    const setAbs = side === "left" ? setLeftAbsPath : setRightAbsPath;

    setLoading(true);
    setErr(null);
    try {
      if (src.kind === "local") {
        const res = await ws.request("filemanager/list", { path: cur.id });
        if (res && res.status === "ok") {
          const relPath = String(res.path || "");
          const absPath = String(res.abs_path || "");
          setAbs(absPath);
          setEntries(normalizeLocalEntries(res.files || [], relPath, absPath));
        } else {
          setEntries([]);
          setErr(res?.message || "Failed to list local folder");
        }
      } else {
        const res = await ws.request(`host/${src.hostname}-files`, {
          title: src.title,
          folder_id: cur.id,
          fld_id: cur.id,
          no_cache: noCache,
        });
        if (res && res.status === "ok") {
          setAbs("");
          setEntries(normalizeCloudEntries(res));
        } else {
          setEntries([]);
          setErr(res?.message || `Failed to list ${src.hostname} folder`);
        }
      }
    } catch (err: any) {
      setEntries([]);
      setErr(err?.message || "Failed to load folder contents");
    } finally {
      setLoading(false);
    }
  };

  const refreshBoth = (noCache = true) => {
    setSelectedKeys(new Set<string>());
    void loadPane("left", noCache);
    void loadPane("right", noCache);
  };

  const loadAccounts = async () => {
    try {
      const res = await ws.request("host/read", {});
      const opts: AccountOption[] = [
        { value: "local", label: "Local Computer (Downloads Root)", source: { kind: "local" } },
      ];
      if (res && res.status === "ok" && res.host && typeof res.host === "object") {
        for (const [hostname, hostData] of Object.entries<any>(res.host)) {
          const uploads = Array.isArray(hostData?.upload) ? hostData.upload : [];
          for (const acc of uploads) {
            if (!acc?.title) continue;
            const badge = getProviderBadge(hostname);
            const s3Sub =
              hostname === "s3" ? getS3ProviderSpec(acc.device_id).name : undefined;
            const hostLabel = s3Sub ? `${s3Sub} (S3)` : badge.label;
            const source: PaneSource = {
              kind: "cloud",
              hostname,
              title: String(acc.title),
              s3ProviderName: s3Sub,
            };
            opts.push({
              value: sourceToValue(source),
              label: `${acc.title} — ${hostLabel}`,
              source,
            });
          }
        }
      }
      setAccountOptions(opts);

      const optionValues = new Set(opts.map((o) => o.value));
      if (!optionValues.has(sourceToValue(leftSource()))) {
        setLeftSource({ kind: "local" });
        setLeftStack([{ id: "", name: "Root" }]);
      }
      if (!optionValues.has(sourceToValue(rightSource()))) {
        setRightSource(opts.length > 1 ? opts[1].source : { kind: "local" });
        setRightStack([{ id: "", name: "Root" }]);
      } else if (!hadPersistedState && opts.length > 1 && rightSource().kind === "local") {
        // Default Right pane to first cloud account on first visit so user sees Local vs Cloud immediately
        setRightSource(opts[1].source);
        setRightStack([{ id: "", name: "Root" }]);
      }
    } catch {
      // keep local fallback
    }
  };

  onMount(() => {
    void loadAccounts().then(() => {
      void loadPane("left", false);
      void loadPane("right", false);
    });

    const onSyncProgress = (msg: any) => {
      const data = msg?.data || msg;
      const cur = banner();
      if (!cur || cur.kind !== "sync" || !data?.task_id || data.task_id !== cur.taskId) return;
      const done =
        Number(data.completed_files || 0) +
        Number(data.updated_files || 0) +
        Number(data.skipped_files || 0);
      const total = Number(data.total_files || 0);
      setBanner({
        ...cur,
        percent: Number(data.percent || 0),
        speedBps: Number(data.speed_bps || 0),
        done,
        total,
        detail: data.current_file
          ? `${data.phase || "syncing"} · ${data.current_file}`
          : `${data.phase || "syncing"} (${done}/${total} files)`,
      });
    };

    const onSyncDone = (msg: any) => {
      const data = msg?.data || msg;
      const cur = banner();
      if (!cur || cur.kind !== "sync" || !data?.task_id || data.task_id !== cur.taskId) return;
      setBanner(null);
      if (data.canceled) {
        showToast("Folder sync canceled by user", "info");
      } else if (data.status === "ok") {
        showToast(data.message || "Folder sync completed!", "ok");
      } else {
        showToast(data.message || "Folder sync finished with errors", "error");
      }
      refreshBoth(true);
    };

    ws.on("host/copyfolder-progress", onSyncProgress);
    ws.on("host/copyfolder", onSyncDone);

    onCleanup(() => {
      if (toastTimer) clearTimeout(toastTimer);
      ws.off("host/copyfolder-progress", onSyncProgress);
      ws.off("host/copyfolder", onSyncDone);
    });
  });

  // Diff computation
  const diffResult = createMemo(() => buildDiffRows(leftEntries(), rightEntries()));

  const visibleRows = createMemo(() => {
    const filter = diffFilter();
    const q = searchQuery().trim().toLowerCase();
    return diffResult().rows.filter((row) => {
      if (q && !row.name.toLowerCase().includes(q)) return false;
      if (filter === "all") return true;
      if (filter === "diffs") {
        return (
          row.status === "left_only" ||
          row.status === "right_only" ||
          row.status === "size_diff" ||
          row.status === "folder_left" ||
          row.status === "folder_right"
        );
      }
      if (filter === "left_only") {
        return row.status === "left_only" || row.status === "folder_left";
      }
      if (filter === "right_only") {
        return row.status === "right_only" || row.status === "folder_right";
      }
      if (filter === "size_diff") return row.status === "size_diff";
      if (filter === "matched") return row.status === "matched" || row.status === "folder_both";
      return true;
    });
  });

  const handleSelectSource = (side: "left" | "right", val: string) => {
    const found = accountOptions().find((o) => o.value === val);
    if (!found) return;
    setSelectedKeys(new Set<string>());
    if (side === "left") {
      setLeftSource(found.source);
      setLeftStack([{ id: "", name: "Root" }]);
      void loadPane("left", false);
    } else {
      setRightSource(found.source);
      setRightStack([{ id: "", name: "Root" }]);
      void loadPane("right", false);
    }
  };

  const handleSwapPanes = () => {
    const ls = leftSource();
    const lst = leftStack();
    const rs = rightSource();
    const rst = rightStack();
    setSelectedKeys(new Set<string>());
    setLeftSource(rs);
    setLeftStack(rst);
    setRightSource(ls);
    setRightStack(lst);
    void loadPane("left", false);
    void loadPane("right", false);
  };

  const navigatePaneToFolder = (side: "left" | "right", entry: PaneEntry, linkedPeer?: PaneEntry | null) => {
    if (!entry.isFolder) return;
    setSelectedKeys(new Set<string>());
    if (side === "left") {
      setLeftStack((prev) => [...prev, { id: entry.id, name: entry.name }]);
      void loadPane("left", false);
      if (lockstep() && linkedPeer?.isFolder) {
        setRightStack((prev) => [...prev, { id: linkedPeer.id, name: linkedPeer.name }]);
        void loadPane("right", false);
      }
    } else {
      setRightStack((prev) => [...prev, { id: entry.id, name: entry.name }]);
      void loadPane("right", false);
      if (lockstep() && linkedPeer?.isFolder) {
        setLeftStack((prev) => [...prev, { id: linkedPeer.id, name: linkedPeer.name }]);
        void loadPane("left", false);
      }
    }
  };

  const navigateUp = (side: "left" | "right") => {
    const stack = side === "left" ? leftStack() : rightStack();
    if (stack.length <= 1) return;
    setSelectedKeys(new Set<string>());
    if (side === "left") {
      setLeftStack(stack.slice(0, -1));
      void loadPane("left", false);
      if (lockstep() && rightStack().length > 1) {
        setRightStack(rightStack().slice(0, -1));
        void loadPane("right", false);
      }
    } else {
      setRightStack(stack.slice(0, -1));
      void loadPane("right", false);
      if (lockstep() && leftStack().length > 1) {
        setLeftStack(leftStack().slice(0, -1));
        void loadPane("left", false);
      }
    }
  };

  const jumpBreadcrumb = (side: "left" | "right", idx: number) => {
    setSelectedKeys(new Set<string>());
    if (side === "left") {
      setLeftStack(leftStack().slice(0, idx + 1));
      void loadPane("left", false);
    } else {
      setRightStack(rightStack().slice(0, idx + 1));
      void loadPane("right", false);
    }
  };

  // --- Single Item File Operations ---

  const handleCreateFolder = async (side: "left" | "right") => {
    const src = side === "left" ? leftSource() : rightSource();
    const cur = side === "left" ? leftCurrentFolder() : rightCurrentFolder();
    const name = await showPrompt({
      title: `New Folder (${side === "left" ? "Left" : "Right"} Pane)`,
      message: "Enter a folder name to create:",
      placeholder: "e.g. Backups",
      confirmText: "Create Folder",
    });
    if (!name || !name.trim()) return;
    try {
      const res =
        src.kind === "local"
          ? await ws.request("filemanager/mkdir", { path: cur.id, name: name.trim() })
          : await ws.request("host/createfolder", {
              hostname: src.hostname,
              title: src.title,
              parent_id: cur.id,
              name: name.trim(),
            });
      if (res && res.status === "ok") {
        showToast(`Created folder "${name.trim()}"`, "ok");
        void loadPane(side, true);
      } else {
        showToast(res?.message || "Failed to create folder", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to create folder", "error");
    }
  };

  const handleRenameItem = async (side: "left" | "right", entry: PaneEntry) => {
    const src = side === "left" ? leftSource() : rightSource();
    const cur = side === "left" ? leftCurrentFolder() : rightCurrentFolder();
    const nextName = await showPrompt({
      title: `Rename ${entry.isFolder ? "Folder" : "File"}`,
      message: `Rename "${entry.name}" to:`,
      defaultValue: entry.name,
      confirmText: "Rename",
    });
    if (!nextName || !nextName.trim() || nextName.trim() === entry.name) return;
    try {
      let res: any;
      if (src.kind === "local") {
        res = await ws.request("filemanager/rename", {
          path: cur.id,
          oldName: entry.name,
          newName: nextName.trim(),
        });
      } else if (entry.isFolder) {
        res = await ws.request("host/renamefolder", {
          hostname: src.hostname,
          title: src.title,
          folder_id: entry.id,
          fld_id: entry.id,
          name: nextName.trim(),
        });
      } else {
        res = await ws.request("host/renamefile", {
          hostname: src.hostname,
          title: src.title,
          file_id: entry.id,
          name: nextName.trim(),
        });
      }
      if (res && res.status === "ok") {
        showToast(`Renamed to "${nextName.trim()}"`, "ok");
        void loadPane(side, true);
      } else {
        showToast(res?.message || "Rename failed", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "Rename failed", "error");
    }
  };

  const deleteEntryInternal = async (side: "left" | "right", entry: PaneEntry): Promise<boolean> => {
    const src = side === "left" ? leftSource() : rightSource();
    const cur = side === "left" ? leftCurrentFolder() : rightCurrentFolder();
    const res =
      src.kind === "local"
        ? await ws.request("filemanager/delete", { path: cur.id, name: entry.name })
        : entry.isFolder
          ? await ws.request("host/deletefolder", {
              hostname: src.hostname,
              title: src.title,
              folder_id: entry.id,
              fld_id: entry.id,
            })
          : await ws.request("host/deletefile", {
              hostname: src.hostname,
              title: src.title,
              file_id: entry.id,
              file_code: entry.id,
            });
    return Boolean(res && res.status === "ok");
  };

  const handleDeleteSingle = async (side: "left" | "right", entry: PaneEntry) => {
    const ok = await showConfirm({
      title: `Delete ${entry.isFolder ? "Folder" : "File"}?`,
      message: `Permanently delete "${entry.name}" from the ${side === "left" ? "Left" : "Right"} pane?`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const deleted = await deleteEntryInternal(side, entry);
      if (deleted) {
        showToast(`Deleted "${entry.name}"`, "ok");
        void loadPane(side, true);
      } else {
        showToast(`Failed to delete "${entry.name}"`, "error");
      }
    } catch (err: any) {
      showToast(err?.message || "Delete failed", "error");
    }
  };

  // --- Transfer Single Entry Across Panes (supports all 4 combinations!) ---
  const transferSingleEntry = async (
    entry: PaneEntry,
    direction: "ltr" | "rtl",
    opts?: { skipIfExists?: boolean; move?: boolean; existingPeer?: PaneEntry | null }
  ): Promise<{
    ok: boolean;
    skipped?: boolean;
    message?: string;
    backendTaskId?: string;
    isAsyncCloudCopy?: boolean;
  }> => {
    const src = direction === "ltr" ? leftSource() : rightSource();
    const dst = direction === "ltr" ? rightSource() : leftSource();
    const srcFolder = direction === "ltr" ? leftCurrentFolder() : rightCurrentFolder();
    const dstFolder = direction === "ltr" ? rightCurrentFolder() : leftCurrentFolder();
    const dstAbs = direction === "ltr" ? rightAbsPath() : leftAbsPath();
    const skipExisting = opts?.skipIfExists ?? true;

    if (skipExisting && opts?.existingPeer && !entry.isFolder) {
      return { ok: true, skipped: true };
    }

    // 1. Local -> Local
    if (src.kind === "local" && dst.kind === "local") {
      const res = await ws.request("filemanager/copy", {
        src_path: srcFolder.id,
        dst_path: dstFolder.id,
        name: entry.name,
        move: !!opts?.move,
        skip_existing: skipExisting,
        track_in_uploader: true,
        src_folder_name: srcFolder.name || "Root",
        dst_folder_name: dstFolder.name || "Root",
      });
      if (res && res.status === "ok") {
        return { ok: true, skipped: !!res.skipped };
      }
      return { ok: false, message: res?.message || "Local copy failed" };
    }

    // 2. Local -> Cloud
    if (src.kind === "local" && dst.kind === "cloud") {
      if (entry.isFolder) {
        return {
          ok: false,
          message: `Open "${entry.name}" to upload files inside local folders, or select files directly.`,
        };
      }
      const res = await ws.request("host/upload", {
        hostname: dst.hostname,
        title: dst.title,
        file_path: entry.rawPath || entry.id,
        folder_id: dstFolder.id,
        folder_name: dstFolder.name || "Root",
      });
      if (res && res.status === "ok") {
        return { ok: true };
      }
      return { ok: false, message: res?.message || "Upload failed" };
    }

    // 3. Cloud -> Local
    if (src.kind === "cloud" && dst.kind === "local") {
      if (entry.isFolder) {
        return {
          ok: false,
          message: `Open "${entry.name}" to download files from cloud folders.`,
        };
      }
      if (!canDownloadToLocal(src.hostname)) {
        return { ok: false, message: `${src.hostname} does not allow direct file downloads.` };
      }
      const res = await ws.request("host/download-to-local", {
        hostname: src.hostname,
        title: src.title,
        file_id: entry.id,
        file_name: entry.name,
        file_size: entry.size || 0,
        download_url: entry.downloadUrl || "",
        dest_dir: dstAbs || "",
        force: !skipExisting,
        track_in_uploader: true,
        src_folder_name: srcFolder.name || "Root",
        dst_folder_name: dstFolder.name || "Root",
      });
      if (res && res.status === "exists") {
        return { ok: true, skipped: true };
      }
      if (res && res.status === "ok") {
        return { ok: true };
      }
      return { ok: false, message: res?.message || "Download failed" };
    }

    // 4. Cloud -> Cloud
    if (src.kind === "cloud" && dst.kind === "cloud") {
      if (entry.isFolder) {
        if (!canSyncFromSource(src.hostname)) {
          return { ok: false, message: `${src.hostname} cannot be used as a folder sync source.` };
        }
        const res = await ws.request("host/copyfolder", {
          mode: opts?.move ? "move" : "copy",
          src_hostname: src.hostname,
          src_title: src.title,
          src_folder_id: entry.id,
          src_folder_name: entry.name,
          dst_hostname: dst.hostname,
          dst_title: dst.title,
          dst_folder_id: dstFolder.id,
          dst_folder_name: dstFolder.name || "Root",
          compare_mode: "ignore_existing",
          skip_existing: skipExisting,
          delete_mode: "never",
          transfers: 4,
          checkers: 4,
        });
        if (res && res.status === "ok") {
          if (res.task_id) {
            setBanner({
              kind: "sync",
              taskId: String(res.task_id),
              label: `Syncing folder "${entry.name}" (${src.hostname} → ${dst.hostname})`,
              detail: "Scanning & transferring...",
              percent: 0,
              done: 0,
              total: 0,
            });
          }
          return { ok: true };
        }
        return { ok: false, message: res?.message || "Folder copy failed" };
      }

      const res = await ws.request("host/copyfile", {
        mode: opts?.move ? "move" : "copy",
        src_hostname: src.hostname,
        src_title: src.title,
        src_folder_name: srcFolder.name || "Root",
        file_id: entry.id,
        file_name: entry.name,
        file_size: entry.size || 0,
        download_url: entry.downloadUrl || "",
        dst_hostname: dst.hostname,
        dst_title: dst.title,
        dst_folder_id: dstFolder.id,
        dst_folder_name: dstFolder.name || "Root",
      });
      if (res && res.status === "ok") {
        return { ok: true };
      }
      return { ok: false, message: res?.message || "Cloud copy failed" };
    }

    return { ok: false, message: "Unsupported pane combination" };
  };

  const handleRowTransfer = async (row: DiffRow, direction: "ltr" | "rtl") => {
    const entry = direction === "ltr" ? row.left : row.right;
    const peer = direction === "ltr" ? row.right : row.left;
    if (!entry) return;
    setBusyRowKey(row.key);
    try {
      const result = await transferSingleEntry(entry, direction, {
        skipIfExists: true,
        existingPeer: peer,
      });
      if (result.skipped) {
        showToast(`Skipped "${entry.name}" (already exists on destination)`, "info");
      } else if (result.ok) {
        showToast(
          `Started transfer of "${entry.name}" ${direction === "ltr" ? "→ Right" : "← Left"}`,
          "ok"
        );
        const dstSide = direction === "ltr" ? "right" : "left";
        setTimeout(() => void loadPane(dstSide, true), 1200);
      } else {
        await showAlert({
          title: "Transfer Failed",
          message: result.message || `Could not transfer "${entry.name}"`,
          variant: "error",
        });
      }
    } finally {
      setBusyRowKey(null);
    }
  };

  const handleBatchCopy = async (direction: "ltr" | "rtl", skipIfExists: boolean) => {
    const selected = selectedKeys();
    const strategy: CompareStrategy = "ignore_existing";
    const rows = diffResult().rows;
    const targets =
      selected.size > 0
        ? rows.filter((r) => selected.has(r.key) && (direction === "ltr" ? !!r.left : !!r.right))
        : rows.filter((r) => isRowEligibleForCopy(r, direction, strategy) && !r.isFolder);

    if (targets.length === 0) {
      showToast(
        direction === "ltr"
          ? "No eligible Left files to copy to Right."
          : "No eligible Right files to copy to Left.",
        "info"
      );
      return;
    }

    batchCanceled = false;
    let started = 0;
    let skipped = 0;
    let failed = 0;
    const errors: string[] = [];

    setBanner({
      kind: "batch",
      label: `Copying ${targets.length} item(s) ${direction === "ltr" ? "Left → Right" : "Right → Left"}`,
      detail: "Starting...",
      percent: 0,
      done: 0,
      total: targets.length,
    });

    for (let i = 0; i < targets.length; i++) {
      if (batchCanceled) break;
      const row = targets[i];
      const entry = direction === "ltr" ? row.left! : row.right!;
      const peer = direction === "ltr" ? row.right : row.left;
      setBanner({
        kind: "batch",
        label: `Copying ${targets.length} item(s) ${direction === "ltr" ? "Left → Right" : "Right → Left"}`,
        detail: `${i + 1}/${targets.length} · ${entry.name}`,
        percent: Math.round(((i + 1) / targets.length) * 100),
        done: i + 1,
        total: targets.length,
      });

      const res = await transferSingleEntry(entry, direction, {
        skipIfExists,
        existingPeer: peer,
      });
      if (res.skipped) {
        skipped++;
      } else if (res.ok) {
        started++;
      } else {
        failed++;
        if (res.message) errors.push(`${entry.name}: ${res.message}`);
      }
    }

    setBanner(null);
    setSelectedKeys(new Set<string>());
    const summaryMsg = batchCanceled
      ? `Canceled after ${started} transferred, ${skipped} skipped`
      : `Queued/copied ${started} item(s)${skipped > 0 ? `, skipped ${skipped} existing` : ""}${failed > 0 ? `, ${failed} failed` : ""}`;
    showToast(summaryMsg, failed > 0 ? "error" : "ok");
    if (errors.length > 0 && failed === targets.length) {
      await showAlert({
        title: "Transfer Issues",
        message: errors.slice(0, 5).join("\n"),
        variant: "error",
      });
    }
    setTimeout(() => refreshBoth(true), 1200);
  };

  const handleBatchDeleteSelected = async () => {
    const sel = selectedKeys();
    if (sel.size === 0) return;
    const rows = diffResult().rows.filter((r) => sel.has(r.key));
    const leftCount = rows.filter((r) => !!r.left).length;
    const rightCount = rows.filter((r) => !!r.right).length;
    const ok = await showConfirm({
      title: `Delete ${sel.size} Selected Row(s)?`,
      message: `This will permanently delete ${leftCount} item(s) on Left and ${rightCount} item(s) on Right.`,
      confirmText: "Delete Permanently",
      variant: "danger",
    });
    if (!ok) return;

    let deleted = 0;
    let failed = 0;
    for (const r of rows) {
      if (r.left) {
        if (await deleteEntryInternal("left", r.left)) deleted++;
        else failed++;
      }
      if (r.right) {
        if (await deleteEntryInternal("right", r.right)) deleted++;
        else failed++;
      }
    }
    setSelectedKeys(new Set<string>());
    showToast(
      `Deleted ${deleted} item(s)${failed > 0 ? ` (${failed} failed)` : ""}`,
      failed > 0 ? "error" : "ok"
    );
    refreshBoth(true);
  };

  // --- Recursive Cloud Folder Sync Modal (Cloud <-> Cloud) ---
  const canRecursiveCloudSync = (dir: "ltr" | "rtl"): boolean => {
    const s = dir === "ltr" ? leftSource() : rightSource();
    const d = dir === "ltr" ? rightSource() : leftSource();
    return s.kind === "cloud" && d.kind === "cloud" && canSyncFromSource(s.hostname);
  };

  const openSyncModal = (dir: "ltr" | "rtl") => {
    if (!canRecursiveCloudSync(dir)) {
      void handleBatchCopy(dir, true);
      return;
    }

    const clouds = cloudAccountOptions();
    if (clouds.length === 0) {
      showToast("Add at least one cloud account in Host Manager first.", "info");
      return;
    }

    const src = dir === "ltr" ? leftSource() : rightSource();
    const dst = dir === "ltr" ? rightSource() : leftSource();
    const srcFld = dir === "ltr" ? leftCurrentFolder() : rightCurrentFolder();
    const dstFld = dir === "ltr" ? rightCurrentFolder() : leftCurrentFolder();

    const defaultSrcOpt =
      src.kind === "cloud" ? clouds.find((c) => c.value === sourceToValue(src)) : clouds[0];
    const resolvedSrc = defaultSrcOpt || clouds[0];

    const defaultDstOpt =
      dst.kind === "cloud"
        ? clouds.find((c) => c.value === sourceToValue(dst))
        : clouds.find((c) => c.value !== resolvedSrc.value) || clouds[0];
    const resolvedDst = defaultDstOpt || clouds[0];

    setSyncDirection(dir);
    setTaskSrcAccountVal(resolvedSrc.value);
    setTaskSrcFolderId(src.kind === "cloud" ? srcFld.id : "");
    setTaskSrcFolderName(src.kind === "cloud" && srcFld.id ? srcFld.name : "");
    setTaskDstAccountVal(resolvedDst.value);
    setTaskDstFolderId(dst.kind === "cloud" ? dstFld.id : "");
    setSyncMode("copy");
    setTaskCompareMode("ignore_existing");
    setTaskDeleteMode("never");
    setTaskIncludeGlobs("");
    setTaskExcludeGlobs("*.tmp, *.part, .DS_Store");
    setTaskTransfers(4);
    setTaskCheckers(4);
    setTaskMaxRetries(3);
    setTaskMaxDelete(0);
    setTaskCreateEmptyDirs(false);
    setShowSrcPicker(false);
    setSrcPickerStack([]);
    setSrcFolders([]);
    setDryRunResult(null);
    setDryRunError(null);
    setSyncModalOpen(true);
  };

  const loadModalSourceFolders = async (
    targetFolderId?: string,
    nextStack?: RemoteFolderOption[]
  ) => {
    const srcOpt = cloudAccountOptions().find((o) => o.value === taskSrcAccountVal());
    if (!srcOpt || srcOpt.source.kind !== "cloud") return;
    const src = srcOpt.source;
    const fldId = targetFolderId !== undefined ? targetFolderId : taskSrcFolderId().trim();
    setBrowsingSrcFolders(true);
    setShowSrcPicker(true);
    try {
      const res = await ws.request(`host/${src.hostname}-files`, {
        title: src.title,
        folder_id: fldId,
        fld_id: fldId,
      });
      if (res && res.status === "ok") {
        const folders = normalizeCloudEntries(res)
          .filter((e) => e.isFolder && e.id)
          .map((e) => ({ id: e.id, name: e.name }));
        setSrcFolders(folders);
        if (nextStack !== undefined) {
          setSrcPickerStack(nextStack);
        }
      } else {
        setSrcFolders([]);
      }
    } catch {
      setSrcFolders([]);
    } finally {
      setBrowsingSrcFolders(false);
    }
  };

  const resolveSyncAccounts = () => {
    const clouds = cloudAccountOptions();
    const srcOpt = clouds.find((o) => o.value === taskSrcAccountVal());
    const dstOpt = clouds.find((o) => o.value === taskDstAccountVal());
    if (!srcOpt || srcOpt.source.kind !== "cloud" || !dstOpt || dstOpt.source.kind !== "cloud") {
      return null;
    }
    return {
      srcOpt,
      dstOpt,
      src: srcOpt.source,
      dst: dstOpt.source,
    };
  };

  const buildSyncPayload = (dryRun: boolean) => {
    const resolved = resolveSyncAccounts();
    if (!resolved) return null;
    const clampedRetries = Math.max(0, Math.min(8, Number(taskMaxRetries()) || 0));
    const folderId = taskSrcFolderId().trim();
    const folderName = taskSrcFolderName().trim() || (folderId ? folderId : "Root");
    const dstFld = syncDirection() === "ltr" ? rightCurrentFolder() : leftCurrentFolder();
    const dstFolderIdTrim = taskDstFolderId().trim();
    const dstFolderName =
      dstFolderIdTrim && dstFld.id === dstFolderIdTrim
        ? dstFld.name || "Root"
        : dstFolderIdTrim || "Root";
    return {
      mode: syncMode(),
      compare_mode: taskCompareMode(),
      skip_existing: taskCompareMode() === "ignore_existing",
      delete_mode: taskDeleteMode(),
      max_delete: Math.max(0, Number(taskMaxDelete()) || 0),
      transfers: Math.max(1, Math.min(16, Number(taskTransfers()) || 4)),
      checkers: Math.max(1, Math.min(16, Number(taskCheckers()) || 4)),
      max_retries: clampedRetries,
      disable_retries: clampedRetries === 0,
      create_empty_dirs: taskCreateEmptyDirs(),
      include_globs: parseGlobs(taskIncludeGlobs()),
      exclude_globs: parseGlobs(taskExcludeGlobs()),
      src_hostname: resolved.src.hostname,
      src_title: resolved.src.title,
      src_folder_id: folderId,
      src_folder_name: folderName,
      dst_hostname: resolved.dst.hostname,
      dst_title: resolved.dst.title,
      dst_folder_id: dstFolderIdTrim,
      dst_folder_name: dstFolderName,
      dry_run: dryRun,
    };
  };

  const handleRunDryRun = async () => {
    const payload = buildSyncPayload(true);
    if (!payload) {
      setDryRunError("Please select valid Source and Destination cloud accounts.");
      return;
    }
    if (!canSyncFromSource(payload.src_hostname)) {
      setDryRunError(`${payload.src_hostname} does not support direct downloads as a sync source.`);
      return;
    }
    setDryRunLoading(true);
    setDryRunError(null);
    setDryRunResult(null);
    try {
      const res = await ws.request("host/copyfolder", payload, 95000);
      if (res && res.status === "ok" && res.summary) {
        setDryRunResult(res.summary as SyncDryRunSummary);
      } else {
        setDryRunError(res?.message || "Dry-run preview failed");
      }
    } catch (err: any) {
      setDryRunError(err?.message || "Dry-run preview failed");
    } finally {
      setDryRunLoading(false);
    }
  };

  const handleStartRecursiveSync = async () => {
    const payload = buildSyncPayload(false);
    if (!payload) {
      showToast("Please select valid Source and Destination cloud accounts.", "error");
      return;
    }
    if (!canSyncFromSource(payload.src_hostname)) {
      showToast(`${payload.src_hostname} cannot be used as a folder sync source.`, "error");
      return;
    }
    setSyncModalOpen(false);
    try {
      const res = await ws.request("host/copyfolder", payload);
      if (res && res.status === "ok") {
        setBanner({
          kind: "sync",
          taskId: String(res.task_id || ""),
          label: `${payload.mode.toUpperCase()}: ${payload.src_hostname} → ${payload.dst_hostname}`,
          detail: "Scanning folder trees...",
          percent: 0,
          done: 0,
          total: 0,
        });
        showToast(res.message || "Folder sync started!", "ok");
      } else {
        showToast(res?.message || "Failed to start folder sync", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to start folder sync", "error");
    }
  };

  const handleCancelActiveBanner = async () => {
    const cur = banner();
    if (!cur) return;
    if (cur.kind === "batch") {
      batchCanceled = true;
      return;
    }
    if (cur.taskId) {
      try {
        await ws.request("host/copyfolder-cancel", { task_id: cur.taskId });
      } catch {
        // ignore
      }
    }
  };

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectByPredicate = (pred: (r: DiffRow) => boolean) => {
    const next = new Set<string>();
    for (const r of visibleRows()) {
      if (pred(r)) next.add(r.key);
    }
    setSelectedKeys(next);
  };

  // Clear stale selection if visible rows completely reset
  createEffect(() => {
    const keys = new Set(diffResult().rows.map((r) => r.key));
    setSelectedKeys((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const k of prev) {
        if (keys.has(k)) next.add(k);
        else changed = true;
      }
      return changed ? next : prev;
    });
  });

  const renderPaneHeader = (side: "left" | "right") => {
    const src = () => (side === "left" ? leftSource() : rightSource());
    const stack = () => (side === "left" ? leftStack() : rightStack());
    const loading = () => (side === "left" ? leftLoading() : rightLoading());
    const err = () => (side === "left" ? leftError() : rightError());
    const entries = () => (side === "left" ? leftEntries() : rightEntries());
    const bytes = () =>
      side === "left" ? diffResult().stats.leftBytes : diffResult().stats.rightBytes;

    return (
      <div class="bg-[#0D1424] border border-slate-800/90 rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span
            class={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
              side === "left"
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
                : "bg-sky-500/10 text-sky-300 border-sky-500/25"
            }`}
          >
            {side === "left" ? "Left Pane" : "Right Pane"}
          </span>
          <span class="text-[11px] font-mono text-slate-400">
            {entries().length} items · {formatBytes(bytes())}
          </span>
        </div>

        <select
          value={sourceToValue(src())}
          onChange={(e) => handleSelectSource(side, e.currentTarget.value)}
          class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs font-semibold focus:border-indigo-500 outline-none"
        >
          <For each={accountOptions()}>
            {(opt) => (
              <option value={opt.value} selected={sourceToValue(src()) === opt.value}>
                {opt.label}
              </option>
            )}
          </For>
        </select>

        {/* Path Breadcrumbs & Pane Controls */}
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px] min-w-0">
            <For each={stack()}>
              {(node, idx) => (
                <>
                  <Show when={idx() > 0}>
                    <span class="text-slate-600">/</span>
                  </Show>
                  <button
                    type="button"
                    onClick={() => jumpBreadcrumb(side, idx())}
                    class={`px-1.5 py-0.5 rounded-md truncate max-w-[140px] cursor-pointer transition-colors ${
                      idx() === stack().length - 1
                        ? "text-white font-bold bg-slate-800/80"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                    }`}
                  >
                    {node.name}
                  </button>
                </>
              )}
            </For>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={stack().length <= 1}
              onClick={() => navigateUp(side)}
              class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-slate-300 text-[11px] font-bold cursor-pointer"
              title="Go Up One Folder"
            >
              ↑ Up
            </button>
            <button
              type="button"
              onClick={() => void handleCreateFolder(side)}
              class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px] font-bold cursor-pointer"
              title="Create New Folder"
            >
              + Folder
            </button>
            <button
              type="button"
              onClick={() => void loadPane(side, true)}
              class="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title="Reload Folder"
            >
              <span class={loading() ? "animate-spin inline-flex" : "inline-flex"}>
                {Icons.refresh("w-3.5 h-3.5")}
              </span>
            </button>
          </div>
        </div>

        <Show when={err()}>
          <div class="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1.5">
            {err()}
          </div>
        </Show>
      </div>
    );
  };

  const renderStatusPill = (row: DiffRow) => {
    switch (row.status) {
      case "left_only":
        return (
          <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            Left Only
          </span>
        );
      case "folder_left":
        return (
          <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            Folder (L)
          </span>
        );
      case "right_only":
        return (
          <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-sky-500/15 text-sky-300 border border-sky-500/30">
            Right Only
          </span>
        );
      case "folder_right":
        return (
          <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-sky-500/15 text-sky-300 border border-sky-500/30">
            Folder (R)
          </span>
        );
      case "size_diff":
        return (
          <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500/15 text-amber-300 border border-amber-500/30">
            Size Diff
          </span>
        );
      case "folder_both":
        return (
          <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
            Shared Dir
          </span>
        );
      default:
        return (
          <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800/80 text-slate-400 border border-slate-700/60">
            ✓ Same
          </span>
        );
    }
  };

  const rowBgClass = (status: DiffRow["status"]) => {
    switch (status) {
      case "left_only":
      case "folder_left":
        return "bg-emerald-500/[0.045] hover:bg-emerald-500/[0.08]";
      case "right_only":
      case "folder_right":
        return "bg-sky-500/[0.045] hover:bg-sky-500/[0.08]";
      case "size_diff":
        return "bg-amber-500/[0.06] hover:bg-amber-500/[0.1]";
      default:
        return "hover:bg-slate-800/40";
    }
  };

  const stats = () => diffResult().stats;

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-4">
      {/* Page Header */}
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <div class="flex items-center gap-2.5">
            <span class="inline-flex text-indigo-400">{Icons.compare("w-6 h-6")}</span>
            <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Visual Folder Compare &amp; File Manager
            </h1>
          </div>
          <p class="text-xs sm:text-sm text-slate-400 mt-1">
            Compare Local &amp; Cloud folders side by side, spot differences visually, and copy or
            sync files with skip-if-exists protection.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLockstep((v) => !v)}
            class={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
              lockstep()
                ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/40"
                : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
            }`}
            title="When enabled, clicking a shared folder opens it in BOTH Left and Right panes at once"
          >
            <span>{lockstep() ? "🔗" : "⛓️‍💥"}</span>
            <span>Lockstep Nav: {lockstep() ? "ON" : "OFF"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwapPanes()}
            class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
            title="Swap Left and Right Panes"
          >
            ⇄ Swap Panes
          </button>

          <button
            type="button"
            onClick={() => refreshBoth(true)}
            class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>{Icons.refresh("w-3.5 h-3.5")}</span>
            <span>Compare Now</span>
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      <Show when={toast()}>
        {(t) => (
          <div
            class={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
              t().kind === "error"
                ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                : t().kind === "info"
                  ? "bg-sky-500/10 border-sky-500/30 text-sky-300"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
            }`}
          >
            <span>{t().text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              class="opacity-70 hover:opacity-100 cursor-pointer"
            >
              {Icons.close("w-3.5 h-3.5")}
            </button>
          </div>
        )}
      </Show>

      {/* Active Transfer / Folder Sync Progress Banner */}
      <Show when={banner()}>
        {(b) => (
          <div class="p-3.5 rounded-2xl bg-indigo-950/50 border border-indigo-500/35 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-bold text-indigo-200 truncate">{b().label}</div>
                <div class="text-[11px] font-mono text-indigo-300/80 truncate">{b().detail}</div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span class="text-xs font-mono font-bold text-white">
                  {Math.round(b().percent)}%
                </span>
                <button
                  type="button"
                  onClick={() => void handleCancelActiveBanner()}
                  class="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-[11px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                class="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
                style={{ width: `${Math.min(100, Math.max(4, b().percent))}%` }}
              />
            </div>
          </div>
        )}
      </Show>

      {/* Dual Pane Source Pickers & Breadcrumbs */}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {renderPaneHeader("left")}
        {renderPaneHeader("right")}
      </div>

      {/* Action Toolbar & Compare Strategy */}
      <div class="bg-[#0D1424] border border-slate-800/90 rounded-2xl p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          {/* Primary Sync / Copy Actions */}
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleBatchCopy("ltr", true)}
              class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              title="Copy selected or missing Left files to Right (skips files that already exist)"
            >
              Copy → (Skip Exists)
            </button>

            <button
              type="button"
              onClick={() => void handleBatchCopy("rtl", true)}
              class="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              title="Copy selected or missing Right files to Left (skips files that already exist)"
            >
              ← Copy (Skip Exists)
            </button>

            <button
              type="button"
              onClick={() => openSyncModal("ltr")}
              class="px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/35 text-indigo-200 text-xs font-bold transition-colors cursor-pointer"
              title="Sync Left folder to Right folder (with Dry-Run Preview for Cloud-to-Cloud)"
            >
              Sync Folder →
            </button>

            <button
              type="button"
              onClick={() => openSyncModal("rtl")}
              class="px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/35 text-indigo-200 text-xs font-bold transition-colors cursor-pointer"
              title="Sync Right folder to Left folder (with Dry-Run Preview for Cloud-to-Cloud)"
            >
              ← Sync Folder
            </button>

            <Show when={selectedKeys().size > 0}>
              <button
                type="button"
                onClick={() => void handleBatchDeleteSelected()}
                class="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Delete Selected ({selectedKeys().size})
              </button>
            </Show>
          </div>
        </div>

        {/* Visual Diff Filter Pills, Quick Selectors & Search */}
        <div class="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-800/80">
          <div class="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All", count: stats().total },
                { id: "diffs", label: "Differences", count: stats().totalDiffs },
                { id: "left_only", label: "Left Only", count: stats().leftOnly },
                { id: "right_only", label: "Right Only", count: stats().rightOnly },
                { id: "size_diff", label: "Size Diff", count: stats().sizeDiff },
                { id: "matched", label: "Matched", count: stats().matched + stats().sharedFolders },
              ] as { id: DiffFilter; label: string; count: number }[]
            ).map((tab) => (
              <button
                type="button"
                onClick={() => setDiffFilter(tab.id)}
                class={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                  diffFilter() === tab.id
                    ? "bg-indigo-600 text-white border-indigo-500"
                    : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span class="px-1.5 py-0.2 rounded bg-black/25 text-[10px]">{tab.count}</span>
              </button>
            ))}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  selectByPredicate((r) => r.status === "left_only" || r.status === "folder_left")
                }
                class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-emerald-300 font-semibold cursor-pointer"
              >
                Sel Left Only
              </button>
              <button
                type="button"
                onClick={() =>
                  selectByPredicate((r) => r.status === "right_only" || r.status === "folder_right")
                }
                class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sky-300 font-semibold cursor-pointer"
              >
                Sel Right Only
              </button>
              <Show when={selectedKeys().size > 0}>
                <button
                  type="button"
                  onClick={() => setSelectedKeys(new Set<string>())}
                  class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 font-semibold cursor-pointer"
                >
                  Clear ({selectedKeys().size})
                </button>
              </Show>
            </div>

            <input
              type="text"
              value={searchQuery()}
              onInput={(e) => setSearchQuery(e.currentTarget.value)}
              placeholder="Filter filenames..."
              class="w-44 py-1.5 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs placeholder-slate-500 focus:border-indigo-500 outline-none"
            />
          </div>
        </div>
      </div>

      {/* Side-by-Side Visual Comparison Table */}
      <div class="bg-[#0D1424] border border-slate-800/90 rounded-2xl overflow-hidden shadow-xl">
        {/* Column Headers */}
        <div class="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_164px_minmax(0,1fr)] bg-slate-900/90 border-b border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          <div class="px-3.5 py-2.5 flex items-center justify-between">
            <span>Left Folder Contents</span>
            <span>Size / Date</span>
          </div>
          <div class="px-2 py-2.5 text-center border-x border-slate-800/80 hidden md:block">
            Compare &amp; Action
          </div>
          <div class="px-3.5 py-2.5 hidden md:flex items-center justify-between">
            <span>Right Folder Contents</span>
            <span>Size / Date</span>
          </div>
        </div>

        {/* Rows */}
        <Show
          when={!(leftLoading() && rightLoading() && visibleRows().length === 0)}
          fallback={
            <div class="p-10 text-center text-xs text-slate-400">
              Loading both folders for visual comparison...
            </div>
          }
        >
          <Show
            when={visibleRows().length > 0}
            fallback={
              <div class="p-12 text-center space-y-2">
                <div class="text-sm font-bold text-slate-200">
                  {diffFilter() === "diffs"
                    ? "Both folders are completely in sync!"
                    : "No files or folders match this view."}
                </div>
                <p class="text-xs text-slate-500">
                  Pick a different source/destination pane above or clear your filters.
                </p>
              </div>
            }
          >
            <div class="divide-y divide-slate-800/60 max-h-[60vh] overflow-y-auto scrollbar-thin">
              <For each={visibleRows()}>
                {(row) => {
                  const isSel = () => selectedKeys().has(row.key);
                  const isBusy = () => busyRowKey() === row.key;
                  const canCopyLTR = () => !!row.left;
                  const canCopyRTL = () => !!row.right;

                  return (
                    <div
                      class={`grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_164px_minmax(0,1fr)] items-center transition-colors ${rowBgClass(
                        row.status
                      )} ${isSel() ? "ring-1 ring-inset ring-indigo-500/50 bg-indigo-500/10" : ""}`}
                    >
                      {/* LEFT CELL */}
                      <div class="px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
                        <div class="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSel()}
                            onChange={() => toggleSelectKey(row.key)}
                            class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 cursor-pointer shrink-0"
                          />
                          <Show
                            when={row.left}
                            fallback={
                              <span class="text-[11px] italic text-slate-600 select-none">
                                — missing on Left —
                              </span>
                            }
                          >
                            {(leftEntry) => (
                              <div class="flex items-center gap-2 min-w-0">
                                <span
                                  class={`shrink-0 ${
                                    leftEntry().isFolder ? "text-amber-400" : "text-slate-400"
                                  }`}
                                >
                                  {leftEntry().isFolder
                                    ? Icons.folder("w-4 h-4")
                                    : Icons.file("w-4 h-4")}
                                </span>
                                <Show
                                  when={leftEntry().isFolder}
                                  fallback={
                                    <span
                                      class="text-xs font-medium text-slate-200 truncate"
                                      title={leftEntry().name}
                                    >
                                      {leftEntry().name}
                                    </span>
                                  }
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigatePaneToFolder("left", leftEntry(), row.right)
                                    }
                                    class="text-xs font-bold text-indigo-300 hover:text-indigo-200 hover:underline truncate cursor-pointer text-left"
                                    title={`Open "${leftEntry().name}"${
                                      lockstep() && row.right?.isFolder ? " (Lockstep both sides)" : ""
                                    }`}
                                  >
                                    {leftEntry().name}
                                  </button>
                                </Show>
                              </div>
                            )}
                          </Show>
                        </div>

                        <Show when={row.left}>
                          {(leftEntry) => (
                            <div class="flex items-center gap-2 shrink-0">
                              <div class="text-right font-mono text-[10.5px] text-slate-400 leading-tight">
                                <div>
                                  {leftEntry().isFolder ? "Folder" : formatBytes(leftEntry().size)}
                                </div>
                                <div class="text-[9.5px] text-slate-500">
                                  {formatShortDate(leftEntry().modTime)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleRenameItem("left", leftEntry())}
                                class="p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-indigo-300 cursor-pointer"
                                title="Rename on Left"
                              >
                                {Icons.edit("w-3 h-3")}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteSingle("left", leftEntry())}
                                class="p-1 rounded hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 cursor-pointer"
                                title="Delete from Left"
                              >
                                {Icons.trash("w-3 h-3")}
                              </button>
                            </div>
                          )}
                        </Show>
                      </div>

                      {/* CENTER VISUAL DIFF & INLINE ACTION CONTROLS */}
                      <div class="px-2 py-1.5 md:py-2.5 flex items-center justify-center gap-1.5 border-y md:border-y-0 md:border-x border-slate-800/70 bg-slate-950/35">
                        <Show when={canCopyLTR()}>
                          <button
                            type="button"
                            disabled={isBusy()}
                            onClick={() => void handleRowTransfer(row, "ltr")}
                            class="px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-[11px] font-extrabold disabled:opacity-40 cursor-pointer"
                            title="Copy Left → Right"
                          >
                            →
                          </button>
                        </Show>

                        {renderStatusPill(row)}

                        <Show when={canCopyRTL()}>
                          <button
                            type="button"
                            disabled={isBusy()}
                            onClick={() => void handleRowTransfer(row, "rtl")}
                            class="px-2 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/30 border border-sky-500/30 text-sky-300 text-[11px] font-extrabold disabled:opacity-40 cursor-pointer"
                            title="Copy Right → Left"
                          >
                            ←
                          </button>
                        </Show>
                      </div>

                      {/* RIGHT CELL */}
                      <div class="px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
                        <Show
                          when={row.right}
                          fallback={
                            <span class="text-[11px] italic text-slate-600 select-none">
                              — missing on Right —
                            </span>
                          }
                        >
                          {(rightEntry) => (
                            <>
                              <div class="flex items-center gap-2 min-w-0">
                                <span
                                  class={`shrink-0 ${
                                    rightEntry().isFolder ? "text-amber-400" : "text-slate-400"
                                  }`}
                                >
                                  {rightEntry().isFolder
                                    ? Icons.folder("w-4 h-4")
                                    : Icons.file("w-4 h-4")}
                                </span>
                                <Show
                                  when={rightEntry().isFolder}
                                  fallback={
                                    <span
                                      class="text-xs font-medium text-slate-200 truncate"
                                      title={rightEntry().name}
                                    >
                                      {rightEntry().name}
                                    </span>
                                  }
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigatePaneToFolder("right", rightEntry(), row.left)
                                    }
                                    class="text-xs font-bold text-sky-300 hover:text-sky-200 hover:underline truncate cursor-pointer text-left"
                                    title={`Open "${rightEntry().name}"${
                                      lockstep() && row.left?.isFolder ? " (Lockstep both sides)" : ""
                                    }`}
                                  >
                                    {rightEntry().name}
                                  </button>
                                </Show>
                              </div>

                              <div class="flex items-center gap-2 shrink-0">
                                <div class="text-right font-mono text-[10.5px] text-slate-400 leading-tight">
                                  <div>
                                    {rightEntry().isFolder
                                      ? "Folder"
                                      : formatBytes(rightEntry().size)}
                                  </div>
                                  <div class="text-[9.5px] text-slate-500">
                                    {formatShortDate(rightEntry().modTime)}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleRenameItem("right", rightEntry())}
                                  class="p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-sky-300 cursor-pointer"
                                  title="Rename on Right"
                                >
                                  {Icons.edit("w-3 h-3")}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteSingle("right", rightEntry())}
                                  class="p-1 rounded hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 cursor-pointer"
                                  title="Delete from Right"
                                >
                                  {Icons.trash("w-3 h-3")}
                                </button>
                              </div>
                            </>
                          )}
                        </Show>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>
        </Show>
      </div>

      {/* Recursive Cloud Folder Sync Modal (Folder Compare Only) */}
      <Show when={syncModalOpen()}>
        <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm">
          <div class="bg-[#0D1424] border border-indigo-500/40 rounded-2xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl space-y-4 text-xs max-h-[90dvh] overflow-y-auto scrollbar-thin">
            <div class="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 class="text-sm sm:text-base font-bold text-white">
                  Recursive Folder Sync ({syncDirection() === "ltr" ? "Left → Right" : "Right → Left"})
                </h3>
                <p class="text-[11px] text-slate-400 mt-0.5">
                  Configure filters, sync policy, and concurrency, or run Dry-Run Preview before transferring files.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                {Icons.close("w-4 h-4")}
              </button>
            </div>

            {/* Source & Destination Cloud Folder Cards */}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div class="font-bold text-indigo-300 uppercase text-[10px] tracking-wider">
                  Source Cloud Folder
                </div>
                <select
                  value={taskSrcAccountVal()}
                  onChange={(e) => {
                    setTaskSrcAccountVal(e.currentTarget.value);
                    setSrcFolders([]);
                    setSrcPickerStack([]);
                    setShowSrcPicker(false);
                    setDryRunResult(null);
                  }}
                  class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <For each={cloudAccountOptions()}>
                    {(opt) => (
                      <option value={opt.value} selected={opt.value === taskSrcAccountVal()}>
                        {opt.label}
                      </option>
                    )}
                  </For>
                </select>

                <div class="flex items-center gap-2">
                  <input
                    type="text"
                    value={taskSrcFolderId()}
                    onInput={(e) => {
                      setTaskSrcFolderId(e.currentTarget.value);
                      setDryRunResult(null);
                    }}
                    placeholder="Source Folder ID (empty = root)"
                    class="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void loadModalSourceFolders(taskSrcFolderId().trim(), [])}
                    disabled={browsingSrcFolders()}
                    class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 font-bold shrink-0 cursor-pointer"
                  >
                    {browsingSrcFolders() ? "Loading..." : "Pick Folder"}
                  </button>
                </div>

                <Show when={showSrcPicker()}>
                  <div class="rounded-lg bg-slate-950 border border-slate-800 overflow-hidden">
                    <div class="px-2.5 py-1.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          disabled={browsingSrcFolders()}
                          onClick={() => void loadModalSourceFolders("", [])}
                          class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 font-semibold cursor-pointer"
                        >
                          Root
                        </button>
                        <Show when={srcPickerStack().length > 0}>
                          <button
                            type="button"
                            disabled={browsingSrcFolders()}
                            onClick={() => {
                              const next = srcPickerStack().slice(0, -1);
                              const parentId = next.length > 0 ? next[next.length - 1].id : "";
                              void loadModalSourceFolders(parentId, next);
                            }}
                            class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                          >
                            ↑ Up
                          </button>
                        </Show>
                        <span class="text-slate-400 truncate font-mono text-[10px]">
                          /
                          {srcPickerStack()
                            .map((s) => s.name)
                            .join("/")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSrcPicker(false)}
                        class="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                      >
                        {Icons.close("w-3.5 h-3.5")}
                      </button>
                    </div>
                    <div class="max-h-36 overflow-y-auto divide-y divide-slate-800/60">
                      <Show
                        when={srcFolders().length > 0}
                        fallback={
                          <div class="px-3 py-2.5 text-[11px] text-slate-500 text-center">
                            {browsingSrcFolders() ? "Loading folders..." : "No subfolders here"}
                          </div>
                        }
                      >
                        <For each={srcFolders()}>
                          {(f) => (
                            <div class="px-2.5 py-1.5 hover:bg-indigo-500/10 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setTaskSrcFolderId(f.id);
                                  setTaskSrcFolderName(f.name);
                                  setShowSrcPicker(false);
                                  setDryRunResult(null);
                                }}
                                class="flex-1 text-left text-slate-200 hover:text-white flex items-center justify-between gap-2 min-w-0 cursor-pointer"
                              >
                                <span class="truncate font-medium">{f.name}</span>
                                <span class="text-[10px] font-mono text-slate-500 truncate max-w-[100px]">
                                  {f.id}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={browsingSrcFolders()}
                                onClick={() =>
                                  void loadModalSourceFolders(f.id, [...srcPickerStack(), f])
                                }
                                class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[10px] font-semibold shrink-0 cursor-pointer"
                              >
                                Open →
                              </button>
                            </div>
                          )}
                        </For>
                      </Show>
                    </div>
                  </div>
                </Show>

                <input
                  type="text"
                  value={taskSrcFolderName()}
                  onInput={(e) => setTaskSrcFolderName(e.currentTarget.value)}
                  placeholder="Subfolder Name to create on destination (optional)"
                  class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div class="font-bold text-emerald-300 uppercase text-[10px] tracking-wider">
                  Destination Cloud Folder
                </div>
                <select
                  value={taskDstAccountVal()}
                  onChange={(e) => {
                    setTaskDstAccountVal(e.currentTarget.value);
                    setDryRunResult(null);
                  }}
                  class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <For each={cloudAccountOptions()}>
                    {(opt) => (
                      <option value={opt.value} selected={opt.value === taskDstAccountVal()}>
                        {opt.label}
                      </option>
                    )}
                  </For>
                </select>

                <input
                  type="text"
                  value={taskDstFolderId()}
                  onInput={(e) => {
                    setTaskDstFolderId(e.currentTarget.value);
                    setDryRunResult(null);
                  }}
                  placeholder="Destination Parent Folder ID (empty = root)"
                  class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-white"
                />

                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Sync Mode
                    </label>
                    <select
                      value={syncMode()}
                      onChange={(e) => {
                        const val = e.currentTarget.value as "copy" | "sync" | "move";
                        setSyncMode(val);
                        setTaskDeleteMode(val === "sync" ? "after" : "never");
                        setDryRunResult(null);
                      }}
                      class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="copy">Copy New Only (Safe)</option>
                      <option value="sync">Sync Mirror (Delete Extra)</option>
                      <option value="move">Move (Delete Source)</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Compare Policy
                    </label>
                    <select
                      value={taskCompareMode()}
                      onChange={(e) => {
                        setTaskCompareMode(e.currentTarget.value as CompareStrategy);
                        setDryRunResult(null);
                      }}
                      class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="size_mtime">Size &amp; ModTime</option>
                      <option value="size_only">Size Only</option>
                      <option value="ignore_existing">Skip Existing</option>
                      <option value="update_newer">Skip Newer on Dest</option>
                    </select>
                  </div>
                </div>

                <Show when={syncMode() === "sync"}>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Delete Timing
                    </label>
                    <select
                      value={taskDeleteMode()}
                      onChange={(e) => {
                        setTaskDeleteMode(
                          e.currentTarget.value as "never" | "after" | "during" | "before"
                        );
                        setDryRunResult(null);
                      }}
                      class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="after">Delete After Transfers (Safe)</option>
                      <option value="during">Delete During Transfers</option>
                      <option value="before">Delete Before Transfers</option>
                    </select>
                  </div>
                </Show>
              </div>
            </div>

            {/* Filters & Concurrency */}
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Include Globs
                </label>
                <input
                  type="text"
                  value={taskIncludeGlobs()}
                  onInput={(e) => {
                    setTaskIncludeGlobs(e.currentTarget.value);
                    setDryRunResult(null);
                  }}
                  placeholder="*.mp4, *.mkv (empty = all)"
                  class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
                />
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Exclude Globs
                </label>
                <input
                  type="text"
                  value={taskExcludeGlobs()}
                  onInput={(e) => {
                    setTaskExcludeGlobs(e.currentTarget.value);
                    setDryRunResult(null);
                  }}
                  placeholder="*.tmp, *.part, .DS_Store"
                  class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
                />
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Concurrent Transfers (1–16)
                </label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={taskTransfers()}
                  onInput={(e) => setTaskTransfers(Number(e.currentTarget.value) || 4)}
                  class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
                />
              </div>
            </div>

            {/* Advanced Sync Options */}
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Checkers (1–16)
                </label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={taskCheckers()}
                  onInput={(e) => setTaskCheckers(Number(e.currentTarget.value) || 4)}
                  class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
                />
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Max Retries (0–8)
                </label>
                <input
                  type="number"
                  min={0}
                  max={8}
                  value={taskMaxRetries()}
                  onInput={(e) =>
                    setTaskMaxRetries(Math.max(0, Math.min(8, Number(e.currentTarget.value) || 0)))
                  }
                  class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
                />
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Max Delete (0=∞)
                </label>
                <input
                  type="number"
                  min={0}
                  value={taskMaxDelete()}
                  onInput={(e) => setTaskMaxDelete(Math.max(0, Number(e.currentTarget.value) || 0))}
                  class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
                />
              </div>
              <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer pb-1.5 select-none">
                <input
                  type="checkbox"
                  checked={taskCreateEmptyDirs()}
                  onChange={(e) => setTaskCreateEmptyDirs(e.currentTarget.checked)}
                  class="accent-indigo-500"
                />
                <span>Mirror empty dirs</span>
              </label>
            </div>

            <Show when={dryRunError()}>
              <div class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {dryRunError()}
              </div>
            </Show>

            <Show when={dryRunResult()}>
              {(dr) => (
                <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                  <div class="grid grid-cols-4 gap-2 text-center">
                    <div class="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                      <div class="text-sm font-extrabold text-emerald-300">
                        {dr().to_copy_count}
                      </div>
                      <div class="text-[10px] text-emerald-400">Copy</div>
                    </div>
                    <div class="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25">
                      <div class="text-sm font-extrabold text-amber-300">
                        {dr().to_update_count}
                      </div>
                      <div class="text-[10px] text-amber-400">Update</div>
                    </div>
                    <div class="p-2 rounded-lg bg-slate-800/70 border border-slate-700">
                      <div class="text-sm font-extrabold text-slate-300">
                        {dr().skipped_files}
                      </div>
                      <div class="text-[10px] text-slate-400">Skip</div>
                    </div>
                    <div class="p-2 rounded-lg bg-rose-500/10 border border-rose-500/25">
                      <div class="text-sm font-extrabold text-rose-300">
                        {dr().to_delete_count}
                      </div>
                      <div class="text-[10px] text-rose-400">Delete</div>
                    </div>
                  </div>
                  <Show when={(dr().planned_actions?.length || 0) > 0}>
                    <div class="max-h-36 overflow-y-auto space-y-1 text-[11px] font-mono pt-1">
                      <For each={(dr().planned_actions || []).slice(0, 40)}>
                        {(act) => (
                          <div class="flex items-center justify-between gap-2 text-slate-300">
                            <span class="truncate">
                              <span class="uppercase font-bold text-indigo-400 mr-1.5">
                                [{act.action}]
                              </span>
                              {act.rel_path}
                            </span>
                            <Show when={act.size}>
                              <span class="text-slate-500 shrink-0">
                                {formatBytes(act.size || 0)}
                              </span>
                            </Show>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              )}
            </Show>

            <div class="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={dryRunLoading()}
                onClick={() => void handleRunDryRun()}
                class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-indigo-500/40 text-indigo-300 font-bold disabled:opacity-50 cursor-pointer"
              >
                {dryRunLoading() ? "Scanning..." : "Dry-Run Preview"}
              </button>
              <button
                type="button"
                onClick={() => void handleStartRecursiveSync()}
                class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md cursor-pointer"
              >
                Start {syncMode().toUpperCase()}
              </button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}

export default FolderComparePage;
