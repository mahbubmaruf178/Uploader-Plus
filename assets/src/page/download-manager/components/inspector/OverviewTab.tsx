import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";
import {
  handlePause,
  handleResume,
  openDeleteModal,
  openRefreshUrlModal,
} from "../../signals";
import {
  formatBytes,
  formatSpeed,
  formatETA,
  isDownloadingStatus,
  canPauseDownload,
  canResumeDownload,
} from "../../helpers";
import { HttpSegmentsPanel, type SegmentInfo } from "./HttpSegmentsPanel";
import type { TorrentDetails } from "./TorrentTabsPanel";

function ProgressSummaryCard(props: { task: DownloadTask }): JSX.Element {
  const isDownloading = () => isDownloadingStatus(props.task.status);

  return (
    <>
      <div class="bg-slate-950/60 border border-slate-800/80 p-4 rounded-2xl space-y-3 shadow-inner">
        <div class="flex justify-between items-center text-xs font-semibold">
          <span class="text-slate-400">Transfer Progress</span>
          <span class="text-emerald-400 font-bold font-mono">
            {((props.task.progress || 0) * 100).toFixed(1)}%
          </span>
        </div>
        <div class="h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
          <div
            class="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${(props.task.progress || 0) * 100}%` }}
          />
        </div>
        <div class="grid grid-cols-2 gap-2 text-[10px] text-slate-400 font-medium font-mono pt-1">
          <div>
            TOTAL:{" "}
            <span class="text-slate-200 font-bold">
              {formatBytes(props.task.total || props.task.size)}
            </span>
          </div>
          <div>
            DONE:{" "}
            <span class="text-slate-200 font-bold">
              {formatBytes(props.task.downloaded || 0)}
            </span>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="bg-[#0D1424]/60 border border-slate-800/80 p-3 rounded-xl flex flex-col justify-between">
          <span class="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
            Download Speed
          </span>
          <span class="text-xs font-extrabold text-emerald-400 font-mono mt-1">
            ↓ {formatSpeed(props.task.speedDl || 0)}
          </span>
        </div>
        <div class="bg-[#0D1424]/60 border border-slate-800/80 p-3 rounded-xl flex flex-col justify-between">
          <span class="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
            Estimated Time (ETA)
          </span>
          <span class="text-xs font-extrabold text-indigo-400 font-mono mt-1">
            {isDownloading() && (props.task.eta || 0) > 0 ? formatETA(props.task.eta) : "—"}
          </span>
        </div>
      </div>

      <Show when={props.task.status === "FAILED" && props.task.error}>
        <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1">
          <div class="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-rose-400">
            {Icons.alertTriangle("w-3.5 h-3.5 shrink-0")}
            <span>Failure Reason</span>
          </div>
          <p class="text-[11px] font-mono break-words">{props.task.error}</p>
        </div>
      </Show>
    </>
  );
}

function TorrentSwarmStats(props: { task: DownloadTask }): JSX.Element {
  const ratio = () =>
    (props.task.downloaded || 0) > 0
      ? ((props.task.uploaded || 0) / (props.task.downloaded || 1)).toFixed(2)
      : "0.00";
  return (
    <div class="grid grid-cols-3 gap-2">
      <div class="bg-slate-900/60 border border-slate-800/80 p-2.5 rounded-xl">
        <span class="text-[9px] font-bold text-slate-500 uppercase">Seeders</span>
        <div class="text-xs font-extrabold text-emerald-400 font-mono mt-0.5">{props.task.seeders || 0}</div>
      </div>
      <div class="bg-slate-900/60 border border-slate-800/80 p-2.5 rounded-xl">
        <span class="text-[9px] font-bold text-slate-500 uppercase">Peers</span>
        <div class="text-xs font-extrabold text-cyan-400 font-mono mt-0.5">
          {props.task.peersConnected || 0}/{props.task.peersTotal || 0}
        </div>
      </div>
      <div class="bg-slate-900/60 border border-slate-800/80 p-2.5 rounded-xl">
        <span class="text-[9px] font-bold text-slate-500 uppercase">Ratio</span>
        <div class="text-xs font-extrabold text-purple-400 font-mono mt-0.5">{ratio()}</div>
      </div>
    </div>
  );
}

function TorrentInfoHashRow(props: {
  infoHash?: string;
  onCopy: (text: string | undefined, label: string) => void;
}): JSX.Element {
  return (
    <Show when={props.infoHash}>
      <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
        <span class="text-slate-500 text-[10px] uppercase">Hash:</span>
        <div class="flex items-center gap-1.5 truncate">
          <span class="text-slate-300 text-[10px] truncate max-w-[170px]" title={props.infoHash}>
            {props.infoHash}
          </span>
          <button
            onClick={() => props.onCopy(props.infoHash, "Torrent Info Hash")}
            class="text-slate-400 hover:text-indigo-400 text-[10px] p-0.5 cursor-pointer"
            title="Copy Hash"
          >
            {Icons.copy("w-3 h-3")}
          </button>
        </div>
      </div>
    </Show>
  );
}

function TorrentMetadataCard(props: {
  task: DownloadTask;
  btDetails: TorrentDetails;
  onCopy: (text: string | undefined, label: string) => void;
}): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 p-3 rounded-xl space-y-1.5 text-xs font-mono">
      <div class="flex justify-between text-slate-400 text-[11px]">
        <span>Pieces:</span>
        <span class="text-slate-200 font-bold">
          {props.btDetails.numPieces || "Fetching..."} × {formatBytes(props.btDetails.pieceLength || 0)}
        </span>
      </div>
      <div class="flex justify-between text-slate-400 text-[11px]">
        <span>Uploaded:</span>
        <span class="text-blue-400 font-bold">{formatBytes(props.task.uploaded || 0)}</span>
      </div>
      <div class="flex justify-between text-slate-400 text-[11px]">
        <span>Upload Speed:</span>
        <span class="text-blue-400 font-bold">↑ {formatSpeed(props.task.speedUl || 0)}</span>
      </div>
      <TorrentInfoHashRow infoHash={props.task.infoHash} onCopy={props.onCopy} />
    </div>
  );
}

function TorrentToggleRow(props: {
  title: string;
  subtitle: string;
  active?: boolean;
  onToggle: () => void;
}): JSX.Element {
  return (
    <div class="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-slate-800">
      <div class="flex flex-col">
        <span class="text-xs font-semibold text-slate-200">{props.title}</span>
        <span class="text-[10px] text-slate-400">{props.subtitle}</span>
      </div>
      <button
        type="button"
        onClick={props.onToggle}
        class={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors cursor-pointer ${
          props.active ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-400 hover:text-white"
        }`}
      >
        {props.active ? "ON" : "OFF"}
      </button>
    </div>
  );
}

function TorrentQuickButtons(props: {
  taskId: string;
  onApplyTorrentAction: (taskId: string, action: string) => Promise<void>;
}): JSX.Element {
  return (
    <div class="grid grid-cols-2 gap-2 pt-1">
      <button
        type="button"
        onClick={() => void props.onApplyTorrentAction(props.taskId, "recheck")}
        class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        {Icons.search("w-3.5 h-3.5")} <span>Force Recheck</span>
      </button>
      <button
        type="button"
        onClick={() => void props.onApplyTorrentAction(props.taskId, "reannounce")}
        class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        {Icons.antenna("w-3.5 h-3.5")} <span>Reannounce</span>
      </button>
    </div>
  );
}

function TorrentDynamicSettings(props: {
  taskId: string;
  btDetails: TorrentDetails;
  onApplyTorrentAction: (taskId: string, action: string) => Promise<void>;
}): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 p-3.5 rounded-2xl space-y-2.5">
      <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Torrent Dynamic Settings</div>
      <TorrentToggleRow
        title="Sequential Download"
        subtitle="Download pieces in order (Ideal for streaming video)"
        active={props.btDetails.sequential}
        onToggle={() => void props.onApplyTorrentAction(props.taskId, "toggle_sequential")}
      />
      <TorrentToggleRow
        title="First / Last Piece Priority"
        subtitle="Prioritize header & trailer chunks for media preview"
        active={props.btDetails.firstLastPriority}
        onToggle={() => void props.onApplyTorrentAction(props.taskId, "toggle_first_last")}
      />
      <TorrentQuickButtons taskId={props.taskId} onApplyTorrentAction={props.onApplyTorrentAction} />
    </div>
  );
}

function TorrentTelemetryCard(props: {
  task: DownloadTask;
  btDetails: TorrentDetails;
  onCopy: (text: string | undefined, label: string) => void;
  onApplyTorrentAction: (taskId: string, action: string) => Promise<void>;
}): JSX.Element {
  return (
    <div class="space-y-3">
      <TorrentSwarmStats task={props.task} />
      <TorrentMetadataCard task={props.task} btDetails={props.btDetails} onCopy={props.onCopy} />
      <TorrentDynamicSettings
        taskId={props.task.id}
        btDetails={props.btDetails}
        onApplyTorrentAction={props.onApplyTorrentAction}
      />
    </div>
  );
}

function DestinationAndActions(props: {
  task: DownloadTask;
  onCopy: (text: string | undefined, label: string) => void;
}): JSX.Element {
  const canPause = () => canPauseDownload(props.task.status);
  const canResume = () => canResumeDownload(props.task.status);
  const isCompleted = () => props.task.status === "COMPLETED";
  const sourceLink = () => props.task.magnet || props.task.url;
  const sourceLinkLabel = () =>
    props.task.magnet
      ? "Magnet URI"
      : props.task.engine === "TORRENT"
        ? "Torrent File"
        : "Download URL";

  return (
    <>
      <div class="space-y-2.5 text-xs">
        <Show when={props.task.destination}>
          <div>
            <div class="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              <span>Save Destination</span>
              <button
                onClick={() => props.onCopy(props.task.destination, "Destination path")}
                class="text-indigo-400 hover:text-indigo-300 text-[10px] font-bold"
              >
                Copy Path
              </button>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 font-mono text-[11px] text-slate-300 break-all select-all">
              {props.task.destination}
            </div>
          </div>
        </Show>

        <Show when={sourceLink()}>
          <div>
            <div class="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              <span>{sourceLinkLabel()}</span>
              <button
                onClick={() => props.onCopy(sourceLink(), sourceLinkLabel())}
                class="text-indigo-400 hover:text-indigo-300 text-[10px] font-bold cursor-pointer"
              >
                Copy Link
              </button>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 font-mono text-[11px] text-slate-300 break-all select-all max-h-24 overflow-y-auto scrollbar-thin">
              {sourceLink()}
            </div>
          </div>
        </Show>

        <Show when={props.task.deleteAfterUpload}>
          <div class="flex items-center gap-2 p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs">
            {Icons.clear("w-4 h-4 shrink-0")}
            <span>Auto-delete local file after upload completed is enabled</span>
          </div>
        </Show>
      </div>

      <div class="pt-2 flex flex-col gap-2">
        <Show when={canPause() || canResume() || (props.task.engine === "HTTP" && !isCompleted())}>
          <div class="flex gap-2">
            <Show when={canPause()}>
              <button
                onClick={() => void handlePause(props.task.id)}
                class="flex-1 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {Icons.pause("w-3.5 h-3.5")}
                <span>Pause Download</span>
              </button>
            </Show>
            <Show when={canResume()}>
              <button
                onClick={() => void handleResume(props.task.id)}
                class="flex-1 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {Icons.play("w-3.5 h-3.5")}
                <span>Resume Download</span>
              </button>
            </Show>
            <Show when={props.task.engine === "HTTP" && !isCompleted()}>
              <button
                onClick={() => openRefreshUrlModal(props.task)}
                class="py-2.5 px-3 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                title="Refresh Download Address"
              >
                {Icons.refresh("w-3.5 h-3.5")}
                <span>Refresh URL</span>
              </button>
            </Show>
          </div>
        </Show>

        <button
          onClick={() => openDeleteModal(props.task)}
          class="w-full py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-400 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {Icons.trash("w-3.5 h-3.5")}
          <span>Delete Task...</span>
        </button>
      </div>
    </>
  );
}

interface OverviewTabProps {
  task: DownloadTask;
  segments: SegmentInfo[];
  btDetails: TorrentDetails;
  onCopy: (text: string | undefined, label: string) => void;
  onApplyTorrentAction: (taskId: string, action: string) => Promise<void>;
}

export function OverviewTab(props: OverviewTabProps): JSX.Element {
  return (
    <div class="space-y-4">
      <ProgressSummaryCard task={props.task} />

      <Show when={props.task.engine === "TORRENT"}>
        <TorrentTelemetryCard
          task={props.task}
          btDetails={props.btDetails}
          onCopy={props.onCopy}
          onApplyTorrentAction={props.onApplyTorrentAction}
        />
      </Show>

      <Show when={props.task.engine === "HTTP"}>
        <HttpSegmentsPanel
          segments={props.segments}
          connections={props.task.connections}
          status={props.task.status}
        />
      </Show>

      <DestinationAndActions task={props.task} onCopy={props.onCopy} />
    </div>
  );
}
