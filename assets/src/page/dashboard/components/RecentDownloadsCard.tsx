import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes, statusBadgeClass } from "../helpers";
import type { DashboardStats } from "../types";

interface RecentDownloadsCardProps {
  downloads: DashboardStats["downloads"];
}

export function RecentDownloadsCard(props: RecentDownloadsCardProps): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-bold text-white flex items-center gap-2">
          <span class="text-indigo-400 flex items-center">{Icons.download("w-4 h-4")}</span>
          <span>Recent Downloads (SQLite)</span>
        </h3>
        <span class="text-[11px] text-slate-400 font-mono">
          Showing {(props.downloads.recent || []).length} of {props.downloads.total || 0}
        </span>
      </div>

      <Show
        when={(props.downloads.recent || []).length > 0}
        fallback={
          <div class="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            No downloads recorded yet.
          </div>
        }
      >
        <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
          <For each={props.downloads.recent || []}>
            {(item) => (
              <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="text-xs font-bold text-slate-200 truncate" title={item.name}>
                    {item.name}
                  </div>
                  <span
                    class={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusBadgeClass(
                      item.status
                    )}`}
                  >
                    {item.status}
                  </span>
                </div>
                <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>
                    {item.engine} · {formatBytes(item.downloaded || 0)} /{" "}
                    {formatBytes(item.size || 0)}
                  </span>
                  <span>{(item.progress || 0).toFixed(1)}%</span>
                </div>
                <div class="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden">
                  <div
                    class="bg-indigo-500 h-1.5 rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, item.progress || 0))}%` }}
                  />
                </div>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
