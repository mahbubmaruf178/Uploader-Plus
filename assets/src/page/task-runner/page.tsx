import { For, Show, createMemo, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import ws from "@/lib/ws";
import { Icons } from "@/components/Icons";
import { providersSignal, getProviderBadge } from "@/lib/providers";
import { showConfirm, showAlert } from "@/lib/dialog";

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
  mode: "copy" | "sync" | "move";
  compare_mode: "size_mtime" | "size_only" | "ignore_existing" | "update_newer";
  delete_mode: "never" | "after" | "during" | "before";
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

interface CloudAccountOption {
  key: string;
  hostname: string;
  title: string;
  label: string;
}

interface RemoteFolderOption {
  id: string;
  name: string;
}

const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx >= 2 ? 2 : 0)} ${units[idx]}`;
};

const formatTime = (iso?: string): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
};

export function TaskRunnerPage(): JSX.Element {
  const [tasks, setTasks] = createSignal<SyncTask[]>([]);
  const [accounts, setAccounts] = createSignal<CloudAccountOption[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [showForm, setShowForm] = createSignal(false);
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [toast, setToast] = createSignal<{ type: "ok" | "error"; text: string } | null>(null);

  // Form fields
  const [name, setName] = createSignal("");
  const [runMode, setRunMode] = createSignal<"watch" | "once">("watch");
  const [intervalMinutes, setIntervalMinutes] = createSignal(15);
  const [enabled, setEnabled] = createSignal(true);
  const [syncMode, setSyncMode] = createSignal<"copy" | "sync" | "move">("copy");
  const [compareMode, setCompareMode] = createSignal<
    "size_mtime" | "size_only" | "ignore_existing" | "update_newer"
  >("size_mtime");
  const [deleteMode, setDeleteMode] = createSignal<"never" | "after" | "during" | "before">("never");
  const [transfers, setTransfers] = createSignal(4);
  const [checkers, setCheckers] = createSignal(4);
  const [maxRetries, setMaxRetries] = createSignal(3);
  const [maxDelete, setMaxDelete] = createSignal(0);
  const [createEmptyDirs, setCreateEmptyDirs] = createSignal(false);
  const [includeGlobs, setIncludeGlobs] = createSignal("");
  const [excludeGlobs, setExcludeGlobs] = createSignal("*.tmp, *.part, .DS_Store");
  const [srcAccountKey, setSrcAccountKey] = createSignal("");
  const [srcFolderId, setSrcFolderId] = createSignal("");
  const [srcFolderName, setSrcFolderName] = createSignal("");
  const [dstAccountKey, setDstAccountKey] = createSignal("");
  const [dstFolderId, setDstFolderId] = createSignal("");
  const [runImmediately, setRunImmediately] = createSignal(true);
  const [fallbackSrcAccount, setFallbackSrcAccount] = createSignal<CloudAccountOption | null>(null);
  const [fallbackDstAccount, setFallbackDstAccount] = createSignal<CloudAccountOption | null>(null);

  let formRef: HTMLFormElement | undefined;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  // Quick folder picker for Source
  const [browsingSrcFolders, setBrowsingSrcFolders] = createSignal(false);
  const [showSrcPicker, setShowSrcPicker] = createSignal(false);
  const [srcPickerStack, setSrcPickerStack] = createSignal<RemoteFolderOption[]>([]);
  const [srcFolders, setSrcFolders] = createSignal<RemoteFolderOption[]>([]);

  // Dry-run state per task
  const [dryRunLoadingId, setDryRunLoadingId] = createSignal<string | null>(null);
  const [dryRunResult, setDryRunResult] = createSignal<{ taskId: string; summary: any } | null>(null);

  const notify = (text: string, type: "ok" | "error" = "ok") => {
    if (toastTimer) clearTimeout(toastTimer);
    setToast({ text, type });
    toastTimer = setTimeout(() => {
      setToast(null);
      toastTimer = null;
    }, 4500);
  };

  onCleanup(() => {
    if (toastTimer) clearTimeout(toastTimer);
  });

  const loadAccounts = async () => {
    try {
      const res = await ws.request("host/read", {});
      if (res?.status === "ok" && res.host) {
        const list: CloudAccountOption[] = [];
        const providers = providersSignal.value;
        const order = providers.length > 0 ? providers.map((p) => p.id) : Object.keys(res.host);
        for (const id of order) {
          const uploads = res.host[id]?.upload;
          if (!Array.isArray(uploads)) continue;
          const badge = getProviderBadge(id);
          uploads.forEach((u: any, idx: number) => {
            const title = u.title || "";
            list.push({
              key: `${id}::${title || idx}`,
              hostname: id,
              title,
              label: `${title || `${badge.label} #${idx + 1}`} (${badge.label})`,
            });
          });
        }
        setAccounts(list);
        if (!editingId()) {
          if (!srcAccountKey() && list.length > 0) setSrcAccountKey(list[0].key);
          if (!dstAccountKey() && list.length > 1) setDstAccountKey(list[1].key);
          else if (!dstAccountKey() && list.length > 0) setDstAccountKey(list[0].key);
        } else {
          const fbSrc = fallbackSrcAccount();
          if (fbSrc) {
            const matched = list.find(
              (a) => a.hostname === fbSrc.hostname && (a.title || "") === (fbSrc.title || "")
            );
            if (matched && srcAccountKey() === fbSrc.key) {
              setSrcAccountKey(matched.key);
              setFallbackSrcAccount(null);
            }
          }
          const fbDst = fallbackDstAccount();
          if (fbDst) {
            const matched = list.find(
              (a) => a.hostname === fbDst.hostname && (a.title || "") === (fbDst.title || "")
            );
            if (matched && dstAccountKey() === fbDst.key) {
              setDstAccountKey(matched.key);
              setFallbackDstAccount(null);
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed to load host accounts:", err);
    }
  };

  const loadTasks = async () => {
    setLoading(true);
    try {
      const res = await ws.request("tasks/list", {});
      if (res?.status === "ok" && Array.isArray(res.tasks)) {
        setTasks(res.tasks as SyncTask[]);
      }
    } catch (err) {
      console.error("Failed to load sync tasks:", err);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadAccounts();
    void loadTasks();

    const onUpdated = (msg: any) => {
      const updated = msg?.task as SyncTask | undefined;
      if (!updated?.id) return;
      setTasks((prev) => {
        const idx = prev.findIndex((t) => t.id === updated.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updated;
          return next;
        }
        return [updated, ...prev];
      });
    };

    const onProgress = (msg: any) => {
      const taskId = msg?.task_id;
      const progress = msg?.progress as LiveSyncProgress | undefined;
      if (!taskId || !progress) return;
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: "RUNNING", live_progress: progress } : t))
      );
    };

    ws.on("tasks/updated", onUpdated);
    ws.on("tasks/progress", onProgress);
    onCleanup(() => {
      ws.off("tasks/updated", onUpdated);
      ws.off("tasks/progress", onProgress);
    });
  });

  const stats = createMemo(() => {
    const list = tasks();
    return {
      total: list.length,
      watchers: list.filter((t) => t.run_mode === "watch" && t.enabled).length,
      running: list.filter((t) => t.status === "RUNNING").length,
      syncedFiles: list.reduce((acc, t) => acc + (t.total_files_synced || 0), 0),
    };
  });

  const srcAccountOptions = createMemo(() => {
    const base = accounts();
    const fb = fallbackSrcAccount();
    if (fb && !base.some((a) => a.key === fb.key)) {
      return [fb, ...base];
    }
    return base;
  });

  const dstAccountOptions = createMemo(() => {
    const base = accounts();
    const fb = fallbackDstAccount();
    if (fb && !base.some((a) => a.key === fb.key)) {
      return [fb, ...base];
    }
    return base;
  });

  const findAccountByKey = (key: string): CloudAccountOption | undefined =>
    accounts().find((a) => a.key === key) ||
    (fallbackSrcAccount()?.key === key ? fallbackSrcAccount() || undefined : undefined) ||
    (fallbackDstAccount()?.key === key ? fallbackDstAccount() || undefined : undefined);

  const openNewForm = () => {
    setEditingId(null);
    setFallbackSrcAccount(null);
    setFallbackDstAccount(null);
    setName("");
    setRunMode("watch");
    setIntervalMinutes(15);
    setEnabled(true);
    setSyncMode("copy");
    setCompareMode("size_mtime");
    setDeleteMode("never");
    setTransfers(4);
    setCheckers(4);
    setMaxRetries(3);
    setMaxDelete(0);
    setCreateEmptyDirs(false);
    setIncludeGlobs("");
    setExcludeGlobs("*.tmp, *.part, .DS_Store");
    setSrcFolderId("");
    setSrcFolderName("");
    setDstFolderId("");
    setRunImmediately(true);
    setSrcFolders([]);
    setSrcPickerStack([]);
    setShowSrcPicker(false);
    const list = accounts();
    if (!srcAccountKey() && list.length > 0) setSrcAccountKey(list[0].key);
    if (!dstAccountKey() && list.length > 1) setDstAccountKey(list[1].key);
    else if (!dstAccountKey() && list.length > 0) setDstAccountKey(list[0].key);
    setShowForm(true);
    queueMicrotask(() => {
      formRef?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const openEditForm = (t: SyncTask) => {
    setEditingId(t.id);
    setName(t.name);
    setRunMode(t.run_mode === "watch" ? "watch" : "once");
    setIntervalMinutes(t.interval_minutes || 15);
    setEnabled(t.enabled);
    setSyncMode(t.mode || "copy");
    setCompareMode(t.compare_mode || "size_mtime");
    setDeleteMode(t.delete_mode || "never");
    setTransfers(t.transfers || 4);
    setCheckers(t.checkers || 4);
    setMaxRetries(t.disable_retries ? 0 : t.max_retries ?? 3);
    setMaxDelete(Math.max(0, t.max_delete || 0));
    setCreateEmptyDirs(Boolean(t.create_empty_dirs));
    setIncludeGlobs((t.include_globs || []).join(", "));
    setExcludeGlobs((t.exclude_globs || []).join(", "));

    const srcMatch = accounts().find(
      (a) => a.hostname === t.src_hostname && (a.title || "") === (t.src_title || "")
    );
    if (srcMatch) {
      setFallbackSrcAccount(null);
      setSrcAccountKey(srcMatch.key);
    } else {
      const badge = getProviderBadge(t.src_hostname);
      const fb: CloudAccountOption = {
        key: `${t.src_hostname}::${t.src_title || "__saved__"}`,
        hostname: t.src_hostname,
        title: t.src_title || "",
        label: `${t.src_title || badge.label} (${badge.label})`,
      };
      setFallbackSrcAccount(fb);
      setSrcAccountKey(fb.key);
    }

    const dstMatch = accounts().find(
      (a) => a.hostname === t.dst_hostname && (a.title || "") === (t.dst_title || "")
    );
    if (dstMatch) {
      setFallbackDstAccount(null);
      setDstAccountKey(dstMatch.key);
    } else {
      const badge = getProviderBadge(t.dst_hostname);
      const fb: CloudAccountOption = {
        key: `${t.dst_hostname}::${t.dst_title || "__saved__"}`,
        hostname: t.dst_hostname,
        title: t.dst_title || "",
        label: `${t.dst_title || badge.label} (${badge.label})`,
      };
      setFallbackDstAccount(fb);
      setDstAccountKey(fb.key);
    }

    setSrcFolderId(t.src_folder_id || "");
    setSrcFolderName(t.src_folder_name || "");
    setDstFolderId(t.dst_folder_id || "");
    setRunImmediately(false);
    setSrcFolders([]);
    setSrcPickerStack([]);
    setShowSrcPicker(false);
    setShowForm(true);
    queueMicrotask(() => {
      formRef?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const loadSourceFolders = async (targetFolderId?: string, nextStack?: RemoteFolderOption[]) => {
    const src = findAccountByKey(srcAccountKey());
    if (!src) return;
    const fldId = targetFolderId !== undefined ? targetFolderId : srcFolderId().trim();
    setBrowsingSrcFolders(true);
    setShowSrcPicker(true);
    try {
      const res = await ws.request(
        `host/${src.hostname}-files`,
        {
          title: src.title,
          folder_id: fldId,
          fld_id: fldId,
          no_cache: true,
        },
        30000
      );
      if (res?.status === "ok") {
        const items: RemoteFolderOption[] = [];
        if (Array.isArray(res.list)) {
          for (const item of res.list) {
            if (item?.type === "folder") {
              const id = String(item.fld_id ?? item.id ?? item.code ?? "");
              const label = String(item.name || item.title || id);
              if (id) items.push({ id, name: label });
            }
          }
        }
        if (nextStack !== undefined) {
          setSrcPickerStack(nextStack);
        }
        setSrcFolders(items);
        if (items.length === 0) {
          notify("No subfolders found in this folder");
        }
      } else {
        notify(res?.message || "Failed to list source folders", "error");
      }
    } catch (err: any) {
      notify(err?.message || "Failed to list source folders", "error");
    } finally {
      setBrowsingSrcFolders(false);
    }
  };

  const handleSaveTask = async (e: SubmitEvent) => {
    e.preventDefault();
    const src = findAccountByKey(srcAccountKey());
    const dst = findAccountByKey(dstAccountKey());
    if (!src || !dst) {
      notify("Please select both source and destination cloud accounts", "error");
      return;
    }

    const parseGlobs = (raw: string) =>
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const clampedRetries = Math.max(0, Math.min(8, Number.isNaN(maxRetries()) ? 3 : maxRetries()));
    const payload: Record<string, any> = {
      id: editingId() || undefined,
      name: name().trim(),
      enabled: enabled(),
      run_mode: runMode(),
      interval_minutes: Math.max(1, Number(intervalMinutes()) || 15),
      mode: syncMode(),
      compare_mode: compareMode(),
      delete_mode: syncMode() === "sync" ? deleteMode() : "never",
      max_delete: Math.max(0, Number(maxDelete()) || 0),
      transfers: Math.max(1, Math.min(16, Number(transfers()) || 4)),
      checkers: Math.max(1, Math.min(16, Number(checkers()) || 4)),
      max_retries: clampedRetries,
      disable_retries: clampedRetries === 0,
      create_empty_dirs: createEmptyDirs(),
      include_globs: parseGlobs(includeGlobs()),
      exclude_globs: parseGlobs(excludeGlobs()),
      src_hostname: src.hostname,
      src_title: src.title,
      src_folder_id: srcFolderId().trim(),
      src_folder_name: srcFolderName().trim(),
      dst_hostname: dst.hostname,
      dst_title: dst.title,
      dst_folder_id: dstFolderId().trim(),
      run_immediately: !editingId() && runImmediately(),
    };

    setSaving(true);
    try {
      const endpoint = editingId() ? "tasks/update" : "tasks/create";
      const res = await ws.request(endpoint, payload);
      if (res?.status === "ok") {
        if (Array.isArray(res.tasks)) setTasks(res.tasks);
        setShowForm(false);
        setEditingId(null);
        notify(res.message || "Task saved", res.run_error ? "error" : "ok");
      } else {
        notify(res?.message || "Failed to save task", "error");
      }
    } catch (err: any) {
      notify(err?.message || "Failed to save task", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRunNow = async (task: SyncTask) => {
    try {
      const res = await ws.request("tasks/run", { id: task.id });
      if (res?.status === "ok") {
        notify(res.message || `Started sync for "${task.name}"`);
      } else {
        notify(res?.message || "Failed to start sync", "error");
      }
    } catch (err: any) {
      notify(err?.message || "Failed to start sync", "error");
    }
  };

  const handleStop = async (task: SyncTask) => {
    try {
      const res = await ws.request("tasks/stop", { id: task.id });
      if (res?.status === "ok") {
        notify(`Stopping "${task.name}"...`);
      } else {
        notify(res?.message || "Failed to stop task", "error");
      }
    } catch (err: any) {
      notify(err?.message || "Failed to stop task", "error");
    }
  };

  const handleDryRun = async (task: SyncTask) => {
    setDryRunLoadingId(task.id);
    setDryRunResult(null);
    try {
      const res = await ws.request("tasks/run", { id: task.id, dry_run: true }, 95000);
      if (res?.status === "ok" && res.summary) {
        setDryRunResult({ taskId: task.id, summary: res.summary });
      } else {
        void showAlert({
          title: "Dry-Run Failed",
          message: res?.message || "Failed to compute dry-run diff",
          variant: "error",
        });
      }
    } catch (err: any) {
      void showAlert({
        title: "Dry-Run Failed",
        message: err?.message || "Failed to compute dry-run diff",
        variant: "error",
      });
    } finally {
      setDryRunLoadingId(null);
    }
  };

  const handleToggleEnabled = async (task: SyncTask) => {
    try {
      const res = await ws.request("tasks/update", {
        ...task,
        enabled: !task.enabled,
      });
      if (res?.status === "ok") {
        if (Array.isArray(res.tasks)) {
          setTasks(res.tasks);
        } else {
          await loadTasks();
        }
        notify(
          !task.enabled
            ? `Enabled folder watch for "${task.name}"`
            : `Paused folder watch for "${task.name}"`
        );
      } else {
        notify(res?.message || "Failed to toggle task", "error");
      }
    } catch (err: any) {
      notify(err?.message || "Failed to toggle task", "error");
    }
  };

  const handleDelete = async (task: SyncTask) => {
    const ok = await showConfirm({
      title: "Delete Sync Task",
      message: `Remove "${task.name}" from Task Runner? (Remote cloud files will NOT be deleted.)`,
      confirmText: "Delete Task",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const res = await ws.request("tasks/delete", { id: task.id });
      if (res?.status === "ok") {
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        notify("Sync task deleted");
      } else {
        notify(res?.message || "Failed to delete task", "error");
      }
    } catch (err: any) {
      notify(err?.message || "Failed to delete task", "error");
    }
  };

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-6 pb-20">
      {/* Header */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <span>Cloud Task Runner</span>
            <span
              class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30"
              title="Beta feature for testing"
            >
              Beta
            </span>
            <span class="px-2 py-0.5 rounded-full text-xs font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              {stats().total}
            </span>
          </h1>
          <p class="text-xs sm:text-sm text-slate-400 mt-0.5">
            Run 1-time folder syncs on demand or watch cloud folders to automatically sync newly added files (Beta — for testing)
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTasks()}
            class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 cursor-pointer flex items-center gap-1.5"
          >
            {Icons.refresh("w-3.5 h-3.5")}
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openNewForm}
            class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/25 cursor-pointer flex items-center gap-1.5"
          >
            {Icons.plus("w-3.5 h-3.5")}
            <span>Add Sync Task</span>
          </button>
        </div>
      </div>

      {/* Fixed Bottom-Right Toast */}
      <Show when={toast()}>
        {(t) => (
          <div
            class={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl text-xs font-semibold border shadow-2xl backdrop-blur-md flex items-center gap-2.5 animate-slideUp ${
              t().type === "ok"
                ? "bg-emerald-950/95 border-emerald-500/40 text-emerald-200"
                : "bg-rose-950/95 border-rose-500/40 text-rose-200"
            }`}
          >
            <span class="inline-flex shrink-0">
              {t().type === "ok"
                ? Icons.checkCircle("w-4 h-4 text-emerald-400")
                : Icons.alertTriangle("w-4 h-4 text-rose-400")}
            </span>
            <span class="flex-1">{t().text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              class="p-0.5 rounded hover:bg-white/10 text-current opacity-70 hover:opacity-100 cursor-pointer"
            >
              {Icons.close("w-3.5 h-3.5")}
            </button>
          </div>
        )}
      </Show>

      {/* Summary Stats */}
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4">
          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Saved Tasks</div>
          <div class="text-2xl font-extrabold text-white mt-1 font-mono">{stats().total}</div>
        </div>
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4">
          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Active Folder Watchers
          </div>
          <div class="text-2xl font-extrabold text-emerald-400 mt-1 font-mono">{stats().watchers}</div>
        </div>
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4">
          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Running Now</div>
          <div class="text-2xl font-extrabold text-indigo-400 mt-1 font-mono">{stats().running}</div>
        </div>
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4">
          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Files Synced
          </div>
          <div class="text-2xl font-extrabold text-sky-400 mt-1 font-mono">{stats().syncedFiles}</div>
        </div>
      </div>

      {/* Add / Edit Task Form */}
      <Show when={showForm()}>
        <form
          ref={formRef}
          onSubmit={(e) => void handleSaveTask(e)}
          class="bg-[#0D1424] border border-indigo-500/40 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-xs"
        >
          <div class="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 class="text-sm font-bold text-white">
              {editingId() ? "Edit Folder Sync Task" : "Create New Folder Sync Task"}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              {Icons.close("w-4 h-4")}
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                Task Name
              </label>
              <input
                type="text"
                value={name()}
                onInput={(e) => setName(e.currentTarget.value)}
                placeholder="e.g. Watch MEGA Incoming -> Google Drive"
                class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                Execution Schedule
              </label>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRunMode("watch")}
                  class={`px-3 py-2 rounded-xl border font-bold cursor-pointer ${
                    runMode() === "watch"
                      ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  Watch New Files
                </button>
                <button
                  type="button"
                  onClick={() => setRunMode("once")}
                  class={`px-3 py-2 rounded-xl border font-bold cursor-pointer ${
                    runMode() === "once"
                      ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  1-Time Manual Sync
                </button>
              </div>
            </div>
          </div>

          <Show when={runMode() === "watch"}>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
              <div>
                <label class="block text-[10px] font-bold text-emerald-300 uppercase mb-1">
                  Check Folder Every (Minutes)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={intervalMinutes()}
                    onInput={(e) => setIntervalMinutes(Math.max(1, Number(e.currentTarget.value) || 15))}
                    class="w-24 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-white"
                  />
                  <For each={[5, 15, 30, 60]}>
                    {(m) => (
                      <button
                        type="button"
                        onClick={() => setIntervalMinutes(m)}
                        class={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                          intervalMinutes() === m
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-900 text-slate-400 border border-slate-800"
                        }`}
                      >
                        {m}m
                      </button>
                    )}
                  </For>
                </div>
              </div>
              <div class="flex items-center">
                <label class="inline-flex items-center gap-2 text-slate-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enabled()}
                    onChange={(e) => setEnabled(e.currentTarget.checked)}
                    class="accent-emerald-500"
                  />
                  <span>Watcher Enabled (auto-syncs whenever new files appear)</span>
                </label>
              </div>
            </div>
          </Show>

          {/* Source & Destination */}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
              <div class="font-bold text-indigo-300 uppercase text-[10px] tracking-wider">
                Source Cloud Folder
              </div>
              <select
                value={srcAccountKey()}
                onChange={(e) => {
                  setSrcAccountKey(e.currentTarget.value);
                  setSrcFolders([]);
                  setSrcPickerStack([]);
                  setShowSrcPicker(false);
                }}
                class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
              >
                <For each={srcAccountOptions()}>
                  {(a) => (
                    <option value={a.key} selected={a.key === srcAccountKey()}>
                      {a.label}
                    </option>
                  )}
                </For>
              </select>

              <div class="flex items-center gap-2">
                <input
                  type="text"
                  value={srcFolderId()}
                  onInput={(e) => setSrcFolderId(e.currentTarget.value)}
                  placeholder="Source Folder ID (empty = root)"
                  class="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-white"
                />
                <button
                  type="button"
                  onClick={() => void loadSourceFolders(srcFolderId().trim(), [])}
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
                        onClick={() => void loadSourceFolders("", [])}
                        class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 font-semibold cursor-pointer"
                        title="Jump to root folder"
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
                            void loadSourceFolders(parentId, next);
                          }}
                          class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                          title="Go up one folder"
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
                      title="Close folder picker"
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
                                setSrcFolderId(f.id);
                                setSrcFolderName(f.name);
                                setShowSrcPicker(false);
                              }}
                              class="flex-1 text-left text-slate-200 hover:text-white flex items-center justify-between gap-2 min-w-0 cursor-pointer"
                              title="Select this folder"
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
                                void loadSourceFolders(f.id, [...srcPickerStack(), f])
                              }
                              class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[10px] font-semibold shrink-0 cursor-pointer"
                              title="Browse inside this folder"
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
                value={srcFolderName()}
                onInput={(e) => setSrcFolderName(e.currentTarget.value)}
                placeholder="Subfolder Name to create on destination (optional)"
                class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
              <div class="font-bold text-emerald-300 uppercase text-[10px] tracking-wider">
                Destination Cloud Folder
              </div>
              <select
                value={dstAccountKey()}
                onChange={(e) => setDstAccountKey(e.currentTarget.value)}
                class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
              >
                <For each={dstAccountOptions()}>
                  {(a) => (
                    <option value={a.key} selected={a.key === dstAccountKey()}>
                      {a.label}
                    </option>
                  )}
                </For>
              </select>

              <input
                type="text"
                value={dstFolderId()}
                onInput={(e) => setDstFolderId(e.currentTarget.value)}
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
                      setDeleteMode(val === "sync" ? "after" : "never");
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
                    value={compareMode()}
                    onChange={(e) => setCompareMode(e.currentTarget.value as any)}
                    class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  >
                    <option value="size_mtime">Size &amp; ModTime</option>
                    <option value="size_only">Size Only</option>
                    <option value="ignore_existing">Skip Existing</option>
                    <option value="update_newer">Skip Newer on Dest</option>
                  </select>
                </div>
              </div>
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
                value={includeGlobs()}
                onInput={(e) => setIncludeGlobs(e.currentTarget.value)}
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
                value={excludeGlobs()}
                onInput={(e) => setExcludeGlobs(e.currentTarget.value)}
                placeholder="*.tmp, *.part"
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
                value={transfers()}
                onInput={(e) => setTransfers(Number(e.currentTarget.value) || 4)}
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
                value={checkers()}
                onInput={(e) => setCheckers(Number(e.currentTarget.value) || 4)}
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
                value={maxRetries()}
                onInput={(e) => {
                  const n = parseInt(e.currentTarget.value, 10);
                  setMaxRetries(Number.isNaN(n) ? 3 : Math.max(0, Math.min(8, n)));
                }}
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
                value={maxDelete()}
                onInput={(e) => setMaxDelete(Math.max(0, Number(e.currentTarget.value) || 0))}
                class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
              />
            </div>
            <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer pb-1.5 select-none">
              <input
                type="checkbox"
                checked={createEmptyDirs()}
                onChange={(e) => setCreateEmptyDirs(e.currentTarget.checked)}
                class="accent-indigo-500"
              />
              <span>Mirror empty dirs</span>
            </label>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <Show when={!editingId()}>
              <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={runImmediately()}
                  onChange={(e) => setRunImmediately(e.currentTarget.checked)}
                  class="accent-indigo-500"
                />
                <span>Run initial sync immediately after saving</span>
              </label>
            </Show>
            <div class="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving()}
                class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md cursor-pointer disabled:opacity-50"
              >
                {saving() ? "Saving..." : editingId() ? "Update Task" : "Save Task"}
              </button>
            </div>
          </div>
        </form>
      </Show>

      {/* Task List */}
      <Show
        when={!loading()}
        fallback={<div class="text-xs text-slate-400 py-10 text-center">Loading sync tasks...</div>}
      >
        <Show
          when={tasks().length > 0}
          fallback={
            <div class="bg-[#0D1424] border border-dashed border-slate-800 rounded-2xl p-12 text-center space-y-3">
              <div class="text-indigo-400 flex justify-center">{Icons.refresh("w-9 h-9")}</div>
              <h3 class="text-sm font-bold text-white">No Folder Sync Tasks Yet</h3>
              <p class="text-xs text-slate-400 max-w-md mx-auto">
                Add a task to watch a cloud folder and automatically copy newly added files to
                another cloud, or save reusable 1-time folder sync jobs.
              </p>
              <button
                type="button"
                onClick={openNewForm}
                class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                + Create First Sync Task
              </button>
            </div>
          }
        >
          <div class="space-y-3.5">
            <For each={tasks()}>
              {(task) => {
                const isRunning = () => task.status === "RUNNING";
                const srcBadge = getProviderBadge(task.src_hostname);
                const dstBadge = getProviderBadge(task.dst_hostname);
                const dryPlan = () =>
                  dryRunResult()?.taskId === task.id ? dryRunResult()?.summary : null;

                return (
                  <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-5 shadow-xl space-y-3.5 text-xs">
                    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div class="space-y-1.5 min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                          <h3 class="text-sm font-bold text-white truncate">{task.name}</h3>
                          <span
                            class={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                              task.run_mode === "watch"
                                ? task.enabled
                                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                  : "bg-slate-800 text-slate-400 border-slate-700"
                                : "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
                            }`}
                          >
                            {task.run_mode === "watch"
                              ? task.enabled
                                ? `Watch · Every ${task.interval_minutes}m`
                                : "Watch Paused"
                              : "1-Time Manual"}
                          </span>
                          <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-slate-900 text-slate-300 border border-slate-800">
                            {task.mode} · {task.compare_mode}
                          </span>
                          <span
                            class={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                              isRunning()
                                ? "bg-sky-500/15 text-sky-300 border-sky-500/30 animate-pulse"
                                : task.status === "FAILED"
                                  ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                                  : task.status === "COMPLETED"
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                                    : "bg-slate-800/80 text-slate-400 border-slate-700"
                            }`}
                          >
                            {task.status}
                          </span>
                        </div>

                        <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                          <span class={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${srcBadge.cls}`}>
                            {srcBadge.label}
                          </span>
                          <span class="font-mono text-slate-400">
                            {task.src_title || "default"} / {task.src_folder_name || task.src_folder_id || "Root"}
                          </span>
                          <span class="text-indigo-400 font-bold">→</span>
                          <span class={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${dstBadge.cls}`}>
                            {dstBadge.label}
                          </span>
                          <span class="font-mono text-slate-400">
                            {task.dst_title || "default"} / {task.dst_folder_id || "Root"}
                          </span>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Show
                          when={isRunning()}
                          fallback={
                            <button
                              type="button"
                              onClick={() => void handleRunNow(task)}
                              class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer flex items-center gap-1.5"
                            >
                              {Icons.play("w-3 h-3")}
                              <span>Run Sync</span>
                            </button>
                          }
                        >
                          <button
                            type="button"
                            onClick={() => void handleStop(task)}
                            class="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                          >
                            Stop
                          </button>
                        </Show>

                        <button
                          type="button"
                          disabled={isRunning() || dryRunLoadingId() === task.id}
                          onClick={() => void handleDryRun(task)}
                          class="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/25 font-semibold cursor-pointer disabled:opacity-40"
                        >
                          {dryRunLoadingId() === task.id ? "Checking..." : "Dry-Run"}
                        </button>

                        <Show when={task.run_mode === "watch"}>
                          <button
                            type="button"
                            onClick={() => void handleToggleEnabled(task)}
                            class="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                          >
                            {task.enabled ? "Pause Watch" : "Resume Watch"}
                          </button>
                        </Show>

                        <button
                          type="button"
                          onClick={() => openEditForm(task)}
                          class="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                          title="Edit Task"
                        >
                          {Icons.edit("w-3.5 h-3.5")}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(task)}
                          class="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 cursor-pointer"
                          title="Delete Task"
                        >
                          {Icons.trash("w-3.5 h-3.5")}
                        </button>
                      </div>
                    </div>

                    {/* Live Progress Bar (scanning, deleting, and transferring) */}
                    <Show when={isRunning() && task.live_progress ? task.live_progress : null}>
                      {(lp) => {
                        const isTransferPhase = () =>
                          lp().phase === "transferring" ||
                          (lp().active_transfers?.length ?? 0) > 0 ||
                          (lp().total_bytes || 0) > 0 ||
                          (lp().bytes_transferred || 0) > 0;
                        return (
                          <div class="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/30 space-y-1.5">
                            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span class="text-indigo-200 font-semibold truncate">
                                [{(lp().phase || "working").toUpperCase()}]{" "}
                                {lp().current_file || lp().current_folder || "Working..."}
                              </span>
                              <span class="font-mono text-indigo-300">
                                <Show
                                  when={isTransferPhase()}
                                  fallback={
                                    <>
                                      {lp().phase === "deleting"
                                        ? `${lp().deleted_files || 0} deleted`
                                        : `${lp().checked_files || 0} file(s) checked`}
                                    </>
                                  }
                                >
                                  {(lp().percent || 0).toFixed(1)}% ·{" "}
                                  {formatBytes(lp().bytes_transferred)} /{" "}
                                  {formatBytes(lp().total_bytes)}
                                  {lp().speed_bps > 0 ? ` · ${formatBytes(lp().speed_bps)}/s` : ""}
                                </Show>
                              </span>
                            </div>
                            <div class="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                              <Show
                                when={isTransferPhase()}
                                fallback={
                                  <div class="h-1.5 w-1/3 rounded-full bg-indigo-500/80 animate-pulse" />
                                }
                              >
                                <div
                                  class="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400 transition-all"
                                  style={{ width: `${Math.max(4, Math.min(100, lp().percent))}%` }}
                                />
                              </Show>
                            </div>
                          </div>
                        );
                      }}
                    </Show>

                    {/* Dry-Run Preview Box */}
                    <Show when={dryPlan()}>
                      {(plan) => (
                        <div class="p-3 rounded-xl bg-slate-950/80 border border-indigo-500/30 space-y-2 text-[11px]">
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="font-bold text-indigo-300">Dry-Run Diff:</span>
                            <div class="flex flex-wrap items-center gap-3 font-mono">
                              <span class="text-emerald-400">New: {plan().to_copy_count}</span>
                              <span class="text-sky-400">Update: {plan().to_update_count}</span>
                              <span class="text-slate-400">Skip: {plan().skipped_files}</span>
                              <span class="text-rose-400">Delete: {plan().to_delete_count}</span>
                              <span class="text-indigo-300">
                                Transfer: {formatBytes(plan().total_bytes)}
                              </span>
                            </div>
                          </div>
                          <Show when={Array.isArray(plan().errors) && plan().errors.length > 0}>
                            <div class="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1">
                              <div class="font-bold flex items-center gap-1.5">
                                {Icons.alertTriangle("w-3.5 h-3.5 shrink-0 text-rose-400")}
                                <span>{plan().errors.length} error(s) during dry-run:</span>
                              </div>
                              <ul class="list-disc pl-4 space-y-0.5 text-[10px] font-mono text-rose-200/90 max-h-24 overflow-y-auto">
                                <For each={plan().errors}>{(errLine: string) => <li>{errLine}</li>}</For>
                              </ul>
                            </div>
                          </Show>
                        </div>
                      )}
                    </Show>

                    {/* Footer Telemetry */}
                    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70 text-[11px] text-slate-400">
                      <div class="flex flex-wrap items-center gap-3">
                        <span>
                          Runs: <strong class="text-slate-200 font-mono">{task.total_runs}</strong>
                        </span>
                        <span>
                          Synced:{" "}
                          <strong class="text-emerald-400 font-mono">{task.total_files_synced}</strong>
                        </span>
                        <Show when={task.last_failed > 0}>
                          <span class="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 font-mono font-bold">
                            Failed: {task.last_failed}
                          </span>
                        </Show>
                        <Show when={task.last_message}>
                          <span class="text-slate-300">{task.last_message}</span>
                        </Show>
                        <Show when={task.last_error}>
                          <span class="text-rose-400 font-medium">{task.last_error}</span>
                        </Show>
                      </div>
                      <div class="flex flex-wrap items-center gap-3 font-mono text-[10px]">
                        <span>Last: {formatTime(task.last_run_at)}</span>
                        <Show when={task.next_run_at}>
                          <span class="text-emerald-400">Next: {formatTime(task.next_run_at)}</span>
                        </Show>
                      </div>
                    </div>
                  </div>
                );
              }}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}

export default TaskRunnerPage;
