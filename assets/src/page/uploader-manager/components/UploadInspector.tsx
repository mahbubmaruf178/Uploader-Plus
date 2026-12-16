import { Show, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  formatBytes,
  formatETA,
  formatSpeed,
  getHostBadgeMeta,
  canRetryUpload,
  formatUploadRoute,
} from "../helpers";
import {
  selectedTaskComputed,
  selectedTaskIdSignal,
  handleCancelUpload,
  handleRetryUpload,
  handleDeleteUpload,
} from "../signals";

export default function UploadInspector(): JSX.Element {
  const [copied, setCopied] = createSignal(false);

  const copyLink = (url?: string) => {
    if (!url) return;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const closeInspector = () => {
    selectedTaskIdSignal.value = null;
  };

  return (
    <Show when={selectedTaskComputed.value}>
      {(task) => {
        const hostMeta = () => getHostBadgeMeta(task().hostname);
        const isCopy = () =>
          task().source === "COPY" || String(task().id || "").includes("copy");
        const route = () => formatUploadRoute(task());

        return (
          <>
            <div
              class="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
              onClick={closeInspector}
            />
            <aside class="fixed inset-y-0 right-0 z-50 w-full sm:w-96 lg:static lg:z-auto lg:w-80 xl:w-96 bg-[#0B0F19] border-l border-slate-800 flex flex-col h-full shrink-0 select-none animate-slideLeft shadow-2xl lg:shadow-none">
              <div class="p-4 sm:p-6 border-b border-slate-800 flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="text-indigo-400 font-bold inline-flex">
                    {isCopy() ? Icons.refresh("w-4 h-4") : Icons.cloudUpload("w-4 h-4")}
                  </span>
                  <h2 class="text-sm font-bold text-slate-200">
                    {isCopy() ? "Copy / Transfer Task Details" : "Upload Task Details"}
                  </h2>
                </div>
                <button
                  onClick={closeInspector}
                  class="text-slate-500 hover:text-slate-300 p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {Icons.close("w-4 h-4")}
                </button>
              </div>

              <div class="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin">
                <div class="space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      class={`px-2 py-0.5 rounded text-[9px] font-bold ${hostMeta().cls} uppercase inline-flex items-center gap-1`}
                    >
                      {hostMeta().icon("w-3 h-3")}
                      <span>{hostMeta().label}</span>
                    </span>
                    <span
                      class={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                        task().status === "UPLOADING"
                          ? "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                          : task().status === "QUEUED"
                            ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20"
                            : task().status === "COMPLETED"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : task().status === "PAUSED" || task().status === "CANCELLED"
                                ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                                : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                      }`}
                    >
                      {task().status === "CANCELLED" ? "USER CANCELED" : task().status}
                    </span>
                  </div>
                  <h3 class="font-bold text-slate-200 text-sm break-all leading-snug pt-1">
                    {task().name}
                  </h3>
                  <Show when={task().accountTitle}>
                    <div class="text-[11px] text-slate-400">
                      Account: <strong class="text-slate-200">{task().accountTitle}</strong>
                    </div>
                  </Show>
                  <span
                    class="block font-mono text-[10px] text-slate-500 truncate select-all mt-1 bg-slate-900/60 p-2 rounded-lg border border-slate-800/60"
                    title={task().id}
                  >
                    ID: {task().id}
                  </span>
                </div>

                <div class="bg-slate-950/60 border border-slate-800/80 p-4 rounded-2xl space-y-3 shadow-inner">
                  <div class="flex justify-between items-center text-xs font-semibold">
                    <span class="text-slate-400">
                      {isCopy() ? "Transfer Progress" : "Upload Progress"}
                    </span>
                    <span class="text-emerald-400 font-bold font-mono">
                      {((task().progress || 0) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div class="h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                    <div
                      class="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${(task().progress || 0) * 100}%` }}
                    />
                  </div>
                  <div class="grid grid-cols-2 gap-2 text-[10px] text-slate-400 font-medium font-mono pt-1">
                    <div>
                      TOTAL:{" "}
                      <span class="text-slate-200 font-bold">
                        {(task().total || task().size || 0) > 0
                          ? formatBytes(task().total || task().size)
                          : "—"}
                      </span>
                    </div>
                    <div>
                      UPLOADED:{" "}
                      <span class="text-slate-200 font-bold">
                        {formatBytes(task().uploaded || 0)}
                      </span>
                    </div>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-3">
                  <div class="bg-[#0D1424]/60 border border-slate-800/80 p-3.5 rounded-xl flex flex-col justify-between shadow-sm">
                    <span class="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                      {isCopy() ? "Transfer Speed" : "Upload Speed"}
                    </span>
                    <span class="text-xs font-extrabold text-emerald-400 font-mono mt-1">
                      ↑ {formatSpeed(task().speed)}
                    </span>
                  </div>
                  <div class="bg-[#0D1424]/60 border border-slate-800/80 p-3.5 rounded-xl flex flex-col justify-between shadow-sm">
                    <span class="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                      ETA
                    </span>
                    <span class="text-xs font-extrabold text-indigo-400 font-mono mt-1">
                      {task().status === "UPLOADING" && (task().eta || 0) > 0
                        ? formatETA(task().eta)
                        : "—"}
                    </span>
                  </div>
                </div>

                <div class="flex flex-wrap gap-2">
                  <Show when={task().status === "UPLOADING" || task().status === "QUEUED"}>
                    <button
                      onClick={() => handleCancelUpload(task())}
                      class="flex-1 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 text-xs font-bold rounded-xl border border-amber-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {Icons.pause("w-3.5 h-3.5")}
                      <span>Pause / Cancel</span>
                    </button>
                  </Show>
                  <Show when={canRetryUpload(task())}>
                    <button
                      onClick={() => handleRetryUpload(task())}
                      class="flex-1 py-2.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 text-xs font-bold rounded-xl border border-indigo-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {Icons.refresh("w-3.5 h-3.5")}
                      <span>Retry Upload</span>
                    </button>
                  </Show>
                  <button
                    onClick={() => void handleDeleteUpload(task())}
                    class="px-4 py-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-bold rounded-xl border border-rose-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {Icons.trash("w-3.5 h-3.5")}
                    <span>Delete</span>
                  </button>
                </div>

                <Show when={task().resultUrl}>
                  <div class="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-2xl space-y-2">
                    <span class="block text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                      Watchable Video Link
                    </span>
                    <div class="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={task().resultUrl}
                        class="flex-1 bg-slate-950 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-emerald-300 font-mono focus:outline-none"
                      />
                      <button
                        onClick={() => copyLink(task().resultUrl)}
                        class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors shrink-0 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Show when={copied()} fallback="Copy">
                          <span class="inline-flex items-center gap-1">
                            {Icons.check("w-3.5 h-3.5")} Copied!
                          </span>
                        </Show>
                      </button>
                    </div>
                  </div>
                </Show>

                <div class="h-px bg-slate-850" />

                <div class="space-y-3 text-xs">
                  <div class="bg-slate-900/40 p-3 rounded-xl border border-slate-800/60 space-y-2">
                    <div class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Transfer Route
                    </div>
                    <div class="space-y-1.5 text-[11px]">
                      <div class="flex items-start justify-between gap-2">
                        <span class="text-slate-500 shrink-0">Source:</span>
                        <span class="text-slate-200 font-medium text-right break-all">
                          {route().sourceDisplay}
                        </span>
                      </div>
                      <div class="flex items-start justify-between gap-2">
                        <span class="text-slate-500 shrink-0">Destination:</span>
                        <span class="text-sky-300 font-medium text-right break-all">
                          {route().destDisplay}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div class="bg-slate-900/40 p-3 rounded-xl border border-slate-800/60 space-y-2">
                    <div class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Source Path / URL
                    </div>
                    <p class="text-slate-300 font-mono text-[11px] break-all">
                      {task().filePath || "—"}
                    </p>
                  </div>

                  <Show when={task().status === "CANCELLED"}>
                    <div class="bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl text-amber-300 space-y-1">
                      <div class="text-[10px] font-bold uppercase tracking-wider">
                        Status
                      </div>
                      <p class="text-[11px] font-mono">Canceled by user</p>
                    </div>
                  </Show>

                  <Show when={task().status === "FAILED" && task().error}>
                    <div class="bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl text-rose-300 space-y-1">
                      <div class="text-[10px] font-bold uppercase tracking-wider">
                        Status / Error Details
                      </div>
                      <p class="text-[11px] font-mono">{task().error}</p>
                    </div>
                  </Show>
                </div>
              </div>
            </aside>
          </>
        );
      }}
    </Show>
  );
}
