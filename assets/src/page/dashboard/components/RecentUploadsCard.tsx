import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { statusBadgeClass } from "../helpers";
import type { DashboardStats } from "../types";

interface RecentUploadsCardProps {
  uploads: DashboardStats["uploads"];
}

export function RecentUploadsCard(props: RecentUploadsCardProps): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-bold text-white flex items-center gap-2">
          <span class="text-sky-400 flex items-center">{Icons.upload("w-4 h-4")}</span>
          <span>Recent Uploads (SQLite)</span>
        </h3>
        <span class="text-[11px] text-slate-400 font-mono">
          Showing {(props.uploads.recent || []).length} of {props.uploads.total || 0}
        </span>
      </div>

      <Show
        when={(props.uploads.recent || []).length > 0}
        fallback={
          <div class="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            No uploads recorded yet.
          </div>
        }
      >
        <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
          <For each={props.uploads.recent || []}>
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
                <div class="flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    <strong class="uppercase text-slate-300">{item.host}</strong>
                    {item.account_title ? ` (${item.account_title})` : ""} ·{" "}
                    <span class="text-indigo-400">{item.source}</span>
                  </span>
                  <span class="font-mono">{(item.percent || 0).toFixed(1)}%</span>
                </div>
                <Show when={item.video_url}>
                  <div class="pt-0.5">
                    <a
                      href={item.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-[11px] font-mono text-indigo-400 hover:underline truncate flex items-center gap-1"
                    >
                      {Icons.link("w-3 h-3 text-indigo-400 shrink-0")}
                      <span class="truncate">{item.video_url}</span>
                    </a>
                  </div>
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
