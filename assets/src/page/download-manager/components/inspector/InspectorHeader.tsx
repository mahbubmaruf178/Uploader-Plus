import { Index, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";
import { classifyClientSide } from "../../helpers";
import { StatusBadge } from "../StatusBadge";
import { TORRENT_TABS, type InspectorTabId } from "./useInspectorData";

interface InspectorHeaderProps {
  task: DownloadTask;
  activeTab: InspectorTabId;
  onSelectTab: (tab: InspectorTabId) => void;
  getTabLabel: (tb: (typeof TORRENT_TABS)[number]) => string;
  onClose: () => void;
}

export function InspectorHeader(props: InspectorHeaderProps): JSX.Element {
  return (
    <>
      <div class="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="text-indigo-400 font-bold inline-flex">
            {props.task.engine === "TORRENT" ? Icons.magnet("w-4 h-4") : Icons.zap("w-4 h-4")}
          </span>
          <h2 class="text-sm font-bold text-slate-200">
            {props.task.engine === "TORRENT" ? "Torrent Inspector" : "Segment Inspector"}
          </h2>
        </div>
        <button
          onClick={() => props.onClose()}
          class="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          title="Close Inspector"
        >
          {Icons.close("w-4 h-4")}
        </button>
      </div>

      <Show when={props.task.engine === "TORRENT"}>
        <div class="px-5 pt-3 border-b border-slate-800 flex items-center gap-1 bg-[#0D1424]/60">
          <Index each={TORRENT_TABS}>
            {(tb) => (
              <button
                onClick={() => props.onSelectTab(tb().id)}
                class={`px-3 py-1.5 text-xs font-bold rounded-t-lg transition-colors border-b-2 cursor-pointer ${
                  props.activeTab === tb().id
                    ? "border-indigo-500 text-indigo-400 bg-indigo-500/10"
                    : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                }`}
              >
                {props.getTabLabel(tb())}
              </button>
            )}
          </Index>
        </div>
      </Show>
    </>
  );
}

export function InspectorTaskSummary(props: { task: DownloadTask }): JSX.Element {
  const cat = () => classifyClientSide(props.task);

  return (
    <div class="space-y-1.5">
      <div class="flex flex-wrap items-center gap-1.5">
        <span
          class={`px-2 py-0.5 rounded text-[9px] font-bold uppercase flex items-center gap-1 ${
            props.task.engine === "TORRENT"
              ? "bg-purple-500/15 text-purple-300 border border-purple-500/30"
              : "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
          }`}
        >
          <span class="inline-flex">
            {props.task.engine === "TORRENT" ? Icons.magnet("w-3 h-3") : Icons.zap("w-3 h-3")}
          </span>
          <span>{props.task.engine}</span>
        </span>
        <span class="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-300 border border-slate-700/60">
          {cat()}
        </span>
        <Show
          when={(props.task.acceptRange ?? props.task.resumeSupported) && props.task.engine === "HTTP"}
        >
          <span class="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            RESUME SUPPORTED
          </span>
        </Show>
        <StatusBadge status={props.task.status} />
      </div>
      <h3 class="font-bold text-slate-200 text-sm break-all leading-snug pt-1">
        {props.task.name}
      </h3>
    </div>
  );
}
