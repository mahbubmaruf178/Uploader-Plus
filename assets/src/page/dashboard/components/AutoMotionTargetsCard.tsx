import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DashboardStats } from "../types";

interface AutoMotionTargetsCardProps {
  automotion: DashboardStats["automotion"];
  onManageRules: () => void;
}

export function AutoMotionTargetsCard(props: AutoMotionTargetsCardProps): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <span class="text-indigo-400 flex items-center">{Icons.bot("w-4 h-4")}</span>
            <span>
              AutoMotion Target Rules ({props.automotion.active_count || 0}/
              {props.automotion.config_count || 0} Active)
            </span>
          </h3>
          <p class="text-[11px] text-slate-400">Configured in SQLite</p>
        </div>
        <button
          type="button"
          onClick={() => props.onManageRules()}
          class="px-3 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 text-xs font-bold cursor-pointer"
        >
          Manage Rules
        </button>
      </div>

      <Show
        when={(props.automotion.targets || []).length > 0}
        fallback={
          <div class="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            No AutoMotion targets configured yet.
          </div>
        }
      >
        <div class="space-y-2 max-h-56 overflow-y-auto pr-1">
          <For each={props.automotion.targets || []}>
            {(t) => (
              <div class="p-3 rounded-xl bg-slate-900/70 border border-slate-800/90 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span
                    class={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      t.enabled !== false
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        : "bg-slate-800 text-slate-500 border border-slate-700"
                    }`}
                  >
                    {t.enabled !== false ? "ACTIVE" : "OFF"}
                  </span>
                  <span class="text-xs font-bold text-slate-200 uppercase">{t.host}</span>
                  <span class="text-xs text-indigo-300 truncate font-medium">
                    ({t.account_title || " default"})
                  </span>
                </div>
                <div class="flex flex-wrap items-center gap-1 justify-end">
                  <For each={t.extensions || []}>
                    {(ext) => (
                      <span class="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-300">
                        .{ext}
                      </span>
                    )}
                  </For>
                </div>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
