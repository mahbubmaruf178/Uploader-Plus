import { Show, type JSX } from "solid-js";
import type { DownloadTask } from "@/types/app";
import { formatBytes } from "../../helpers";
import { calcShareRatio } from "./helpers";

function totalSizeLabel(task: DownloadTask): string {
  const total = task.total || task.size || 0;
  if (total > 0) return formatBytes(total);
  return task.engine === "TORRENT" ? "Resolving metadata..." : "0 Bytes";
}

export function TaskCardMetrics(props: { task: DownloadTask }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] text-slate-400 font-semibold font-mono">
      <span>
        SIZE: <strong class="text-slate-200">{formatBytes(props.task.downloaded || 0)}</strong> /{" "}
        <strong class="text-slate-200">{totalSizeLabel(props.task)}</strong>
      </span>
      <span>•</span>
      <span>
        PROGRESS: <strong class="text-emerald-400">{((props.task.progress || 0) * 100).toFixed(1)}%</strong>
      </span>
      <Show when={props.task.engine === "TORRENT"}>
        <span>•</span>
        <span class="text-cyan-400">
          PEERS: <strong>{props.task.peersConnected || 0}/{props.task.peersTotal || 0}</strong> (Seeds: {props.task.seeders || 0})
        </span>
        <span>•</span>
        <span class="text-purple-400">RATIO: <strong>{calcShareRatio(props.task)}</strong></span>
      </Show>
    </div>
  );
}
