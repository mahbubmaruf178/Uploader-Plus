import ws from "@/lib/ws";
import { showAlert, showConfirm } from "@/lib/dialog";
import type { TaskRunnerState } from "./taskState";
import type { SyncTask } from "./types";

async function sendTaskCommand(
  endpoint: string,
  payload: Record<string, any>,
  okMessage: (res: any) => string,
  errFallback: string,
  notify: TaskRunnerState["notify"]
): Promise<void> {
  try {
    const res = await ws.request(endpoint, payload);
    if (res?.status === "ok") notify(okMessage(res));
    else notify(res?.message || errFallback, "error");
  } catch (err: any) {
    notify(err?.message || errFallback, "error");
  }
}

function createHandleDryRun(s: TaskRunnerState) {
  return async (task: SyncTask) => {
    s.setDryRunLoadingId(task.id);
    s.setDryRunResult(null);
    try {
      const res = await ws.request("tasks/run", { id: task.id, dry_run: true }, 95000);
      if (res?.status === "ok" && res.summary) {
        s.setDryRunResult({ taskId: task.id, summary: res.summary });
      } else {
        void showAlert({ title: "Dry-Run Failed", message: res?.message || "Failed to compute dry-run diff", variant: "error" });
      }
    } catch (err: any) {
      void showAlert({ title: "Dry-Run Failed", message: err?.message || "Failed to compute dry-run diff", variant: "error" });
    } finally {
      s.setDryRunLoadingId(null);
    }
  };
}

function createHandleToggleEnabled(s: TaskRunnerState, loadTasks: () => Promise<void>) {
  return async (task: SyncTask) => {
    try {
      const res = await ws.request("tasks/update", { ...task, enabled: !task.enabled });
      if (res?.status !== "ok") {
        s.notify(res?.message || "Failed to toggle task", "error");
        return;
      }
      if (Array.isArray(res.tasks)) s.setTasks(res.tasks);
      else await loadTasks();
      s.notify(!task.enabled ? `Enabled folder watch for "${task.name}"` : `Paused folder watch for "${task.name}"`);
    } catch (err: any) {
      s.notify(err?.message || "Failed to toggle task", "error");
    }
  };
}

function createHandleDelete(s: TaskRunnerState) {
  return async (task: SyncTask) => {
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
        s.setTasks((prev) => prev.filter((t) => t.id !== task.id));
        s.notify("Sync task deleted");
      } else {
        s.notify(res?.message || "Failed to delete task", "error");
      }
    } catch (err: any) {
      s.notify(err?.message || "Failed to delete task", "error");
    }
  };
}

export function createTaskRunActions(s: TaskRunnerState, loadTasks: () => Promise<void>) {
  const handleRunNow = (task: SyncTask) =>
    sendTaskCommand("tasks/run", { id: task.id }, (r) => r.message || `Started sync for "${task.name}"`, "Failed to start sync", s.notify);
  const handleStop = (task: SyncTask) =>
    sendTaskCommand("tasks/stop", { id: task.id }, () => `Stopping "${task.name}"...`, "Failed to stop task", s.notify);

  return {
    handleRunNow,
    handleStop,
    handleDryRun: createHandleDryRun(s),
    handleToggleEnabled: createHandleToggleEnabled(s, loadTasks),
    handleDelete: createHandleDelete(s),
  };
}
