import { For, Show, createMemo, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import ws from "@/lib/ws";
import { Icons } from "@/components/Icons";
import { getProviderBadge } from "@/lib/providers";
import type { LiveSyncProgress, SyncTask } from "@/page/task-runner/page";

const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx >= 2 ? 2 : 0)} ${units[idx]}`;
};

export function ActiveTaskRunnerBanner(): JSX.Element {
  const [tasks, setTasks] = createSignal<SyncTask[]>([]);

  onMount(() => {
    void ws
      .request("tasks/list", {})
      .then((res) => {
        if (res?.status === "ok" && Array.isArray(res.tasks)) {
          setTasks(res.tasks as SyncTask[]);
        }
      })
      .catch(() => {});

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
      setTasks((prev) => {
        const exists = prev.some((t) => t.id === taskId);
        if (!exists) return prev;
        return prev.map((t) =>
          t.id === taskId ? { ...t, status: "RUNNING", live_progress: progress } : t
        );
      });
    };

    ws.on("tasks/updated", onUpdated);
    ws.on("tasks/progress", onProgress);
    onCleanup(() => {
      ws.off("tasks/updated", onUpdated);
      ws.off("tasks/progress", onProgress);
    });
  });

  const runningTasks = createMemo(() => tasks().filter((t) => t.status === "RUNNING"));

  const stopTask = (id: string) => {
    ws.send("tasks/stop", { id });
  };

  return (
    <Show when={runningTasks().length > 0}>
      <div class="mb-4 space-y-2">
        <For each={runningTasks()}>
          {(task) => {
            const lp = () => task.live_progress;
            const srcBadge = getProviderBadge(task.src_hostname);
            const dstBadge = getProviderBadge(task.dst_hostname);
            const pct = () => Math.max(2, Math.min(100, lp()?.percent ?? 0));

            return (
              <div class="rounded-2xl bg-[#0D1424] border border-indigo-500/40 p-3.5 sm:p-4 shadow-lg space-y-2.5 text-xs animate-fadeIn">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2 min-w-0">
                    <span class="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
                      {Icons.refresh("w-3.5 h-3.5 animate-spin")}
                    </span>
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
                      Task Runner
                    </span>
                    <span class="font-bold text-white truncate max-w-[240px] sm:max-w-md">
                      {task.name}
                    </span>
                    <span class={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${srcBadge.cls}`}>
                      {srcBadge.short}
                    </span>
                    <span class="text-indigo-400 font-bold">→</span>
                    <span class={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${dstBadge.cls}`}>
                      {dstBadge.short}
                    </span>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    <A
                      href="/tasks"
                      class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[11px] font-semibold no-underline"
                    >
                      Open Tasks
                    </A>
                    <button
                      type="button"
                      onClick={() => stopTask(task.id)}
                      class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] font-bold cursor-pointer"
                    >
                      Stop
                    </button>
                  </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span class="text-slate-300 truncate max-w-full sm:max-w-[60%]">
                    <strong class="text-indigo-300 uppercase font-mono mr-1">
                      [{(lp()?.phase || "scanning").toUpperCase()}]
                    </strong>
                    {lp()?.active_transfers && lp()!.active_transfers!.length > 1
                      ? `${lp()!.active_transfers!.length} active transfers`
                      : lp()?.current_file || task.last_message || "Syncing folder..."}
                  </span>
                  <span class="font-mono text-slate-300 shrink-0">
                    {(lp()?.percent ?? 0).toFixed(1)}% ·{" "}
                    {formatBytes(lp()?.bytes_transferred || 0)} /{" "}
                    {formatBytes(lp()?.total_bytes || 0)}
                    {(lp()?.speed_bps || 0) > 0 ? ` · ${formatBytes(lp()!.speed_bps)}/s` : ""}
                  </span>
                </div>

                <div class="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                  <div
                    class="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400 transition-all duration-300"
                    style={{ width: `${pct()}%` }}
                  />
                </div>
              </div>
            );
          }}
        </For>
      </div>
    </Show>
  );
}

export default ActiveTaskRunnerBanner;
