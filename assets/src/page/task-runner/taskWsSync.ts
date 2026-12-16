import { batch, createMemo, onCleanup, onMount } from "solid-js";
import ws from "@/lib/ws";
import { getProviderBadge, providersSignal } from "@/lib/providers";
import type { TaskRunnerState } from "./taskState";
import type {
  CloudAccountOption,
  LiveSyncProgress,
  SyncTask,
  TaskRunnerStats,
} from "./types";

function parseHostAccounts(hostMap: Record<string, any>): CloudAccountOption[] {
  const list: CloudAccountOption[] = [];
  const providers = providersSignal.value;
  const order = providers.length > 0 ? providers.map((p) => p.id) : Object.keys(hostMap);
  for (const id of order) {
    const uploads = hostMap[id]?.upload;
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
  return list;
}

function matchFallbackAccount(
  list: CloudAccountOption[],
  fb: CloudAccountOption | null,
  currentKey: string,
  setKey: (k: string) => void,
  clearFallback: (v: null) => void
): void {
  if (!fb) return;
  const matched = list.find((a) => a.hostname === fb.hostname && (a.title || "") === (fb.title || ""));
  if (matched && currentKey === fb.key) {
    setKey(matched.key);
    clearFallback(null);
  }
}

function applyLoadedAccounts(s: TaskRunnerState, list: CloudAccountOption[]): void {
  batch(() => {
    s.setAccounts(list);
    if (!s.editingId()) {
      if (!s.srcAccountKey() && list.length > 0) s.setSrcAccountKey(list[0].key);
      if (!s.dstAccountKey() && list.length > 1) s.setDstAccountKey(list[1].key);
      else if (!s.dstAccountKey() && list.length > 0) s.setDstAccountKey(list[0].key);
      return;
    }
    matchFallbackAccount(list, s.fallbackSrcAccount(), s.srcAccountKey(), s.setSrcAccountKey, s.setFallbackSrcAccount);
    matchFallbackAccount(list, s.fallbackDstAccount(), s.dstAccountKey(), s.setDstAccountKey, s.setFallbackDstAccount);
  });
}

function upsertTask(prev: SyncTask[], updated: SyncTask): SyncTask[] {
  const idx = prev.findIndex((t) => t.id === updated.id);
  if (idx < 0) return [updated, ...prev];
  const next = [...prev];
  next[idx] = updated;
  return next;
}

export function createTaskLoaders(s: TaskRunnerState) {
  const loadAccounts = async () => {
    try {
      const res = await ws.request("host/read", {});
      if (res?.status === "ok" && res.host) applyLoadedAccounts(s, parseHostAccounts(res.host));
    } catch (err) {
      console.error("Failed to load host accounts:", err);
    }
  };
  const loadTasks = async () => {
    s.setLoading(true);
    try {
      const res = await ws.request("tasks/list", {});
      if (res?.status === "ok" && Array.isArray(res.tasks)) s.setTasks(res.tasks as SyncTask[]);
    } catch (err) {
      console.error("Failed to load sync tasks:", err);
    } finally {
      s.setLoading(false);
    }
  };
  return { loadAccounts, loadTasks };
}

export function useTaskWsSync(
  s: TaskRunnerState,
  loadAccounts: () => Promise<void>,
  loadTasks: () => Promise<void>
): void {
  const onUpdated = (msg: any) => {
    const updated = msg?.task as SyncTask | undefined;
    if (updated?.id) s.setTasks((prev) => upsertTask(prev, updated));
  };
  const onProgress = (msg: any) => {
    const taskId = msg?.task_id;
    const progress = msg?.progress as LiveSyncProgress | undefined;
    if (!taskId || !progress) return;
    s.setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: "RUNNING", live_progress: progress } : t))
    );
  };
  onMount(() => {
    void loadAccounts();
    void loadTasks();
    ws.on("tasks/updated", onUpdated);
    ws.on("tasks/progress", onProgress);
    onCleanup(() => {
      ws.off("tasks/updated", onUpdated);
      ws.off("tasks/progress", onProgress);
    });
  });
}

export function createTaskStats(s: TaskRunnerState) {
  return createMemo<TaskRunnerStats>(() => {
    const list = s.tasks();
    return {
      total: list.length,
      watchers: list.filter((t) => t.run_mode === "watch" && t.enabled).length,
      running: list.filter((t) => t.status === "RUNNING").length,
      syncedFiles: list.reduce((acc, t) => acc + (t.total_files_synced || 0), 0),
    };
  });
}
