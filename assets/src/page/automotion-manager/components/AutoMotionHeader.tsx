import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  anyTargetEnabledComputed,
  allUniqueExtsComputed,
  loadingSignal,
  fetchAll,
} from "../signals";

export default function AutoMotionHeader(): JSX.Element {
  return (
    <div class="flex flex-col sm:flex-row sm:items-center justify-between pb-4 sm:pb-6 border-b border-slate-800/80 gap-3 sm:gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <span class="text-indigo-400 flex items-center">{Icons.bot("w-6 h-6")}</span>
          <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">Auto Motion Middleware</h1>
          <Show
            when={!loadingSignal.value}
            fallback={
              <span class="am-status-pill am-status-paused">
                <span class="am-pulse-dot" />
                Loading...
              </span>
            }
          >
            <span
              class={`am-status-pill ${
                anyTargetEnabledComputed.value ? "am-status-active" : "am-status-paused"
              }`}
            >
              <span class="am-pulse-dot" />
              {anyTargetEnabledComputed.value ? "Active Pipeline" : "Paused"}
            </span>
          </Show>
        </div>
        <p class="text-xs sm:text-sm text-slate-400 mt-1">
          Automatic post-download middleware: when a download completes, files matching each target&apos;s
          configured extensions (
          <span class="text-indigo-300 font-mono font-bold">
            {loadingSignal.value
              ? "loading..."
              : allUniqueExtsComputed.value.length > 0
                ? allUniqueExtsComputed.value.join(", ")
                : "none"}
          </span>
          ) are automatically uploaded to every enabled target host.
        </p>
      </div>

      <div class="flex items-center gap-3 shrink-0">
        <button
          onClick={fetchAll}
          class="px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-900 border border-slate-800 hover:bg-slate-800 transition-all flex items-center gap-2 cursor-pointer"
        >
          {Icons.refresh("w-3.5 h-3.5")} <span>Refresh</span>
        </button>
      </div>
    </div>
  );
}
