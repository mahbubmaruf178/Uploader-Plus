import { onCleanup, onMount } from "solid-js";
import ws from "@/lib/ws";
import type { CompareState } from "./compareState";
import type { ActiveTransferBanner, PaneSide } from "./types";

function buildSyncProgressBanner(cur: ActiveTransferBanner, data: any): ActiveTransferBanner {
  const done =
    Number(data.completed_files || 0) +
    Number(data.updated_files || 0) +
    Number(data.skipped_files || 0);
  const total = Number(data.total_files || 0);
  return {
    ...cur,
    percent: Number(data.percent || 0),
    speedBps: Number(data.speed_bps || 0),
    done,
    total,
    detail: data.current_file
      ? `${data.phase || "syncing"} · ${data.current_file}`
      : `${data.phase || "syncing"} (${done}/${total} files)`,
  };
}

function handleSyncDoneMessage(
  s: CompareState,
  data: any,
  refreshBoth: (noCache?: boolean) => void
): void {
  const cur = s.banner();
  if (!cur || cur.kind !== "sync" || !data?.task_id || data.task_id !== cur.taskId) return;
  s.setBanner(null);
  if (data.canceled) s.showToast("Folder sync canceled by user", "info");
  else if (data.status === "ok") s.showToast(data.message || "Folder sync completed!", "ok");
  else s.showToast(data.message || "Folder sync finished with errors", "error");
  refreshBoth(true);
}

export function useCompareWsSync(
  s: CompareState,
  loadAccounts: () => Promise<void>,
  loadPane: (side: PaneSide, noCache?: boolean) => Promise<void>,
  refreshBoth: (noCache?: boolean) => void
): void {
  const onSyncProgress = (msg: any) => {
    const data = msg?.data || msg;
    const cur = s.banner();
    if (!cur || cur.kind !== "sync" || !data?.task_id || data.task_id !== cur.taskId) return;
    s.setBanner(buildSyncProgressBanner(cur, data));
  };
  const onSyncDone = (msg: any) => handleSyncDoneMessage(s, msg?.data || msg, refreshBoth);

  onMount(() => {
    void loadAccounts().then(() => {
      if (s.isDisposed()) return;
      void loadPane("left", false);
      void loadPane("right", false);
    });
    ws.on("host/copyfolder-progress", onSyncProgress);
    ws.on("host/copyfolder", onSyncDone);
    onCleanup(() => {
      ws.off("host/copyfolder-progress", onSyncProgress);
      ws.off("host/copyfolder", onSyncDone);
    });
  });
}
