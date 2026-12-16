import { For, Show, createEffect, createSignal, on, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { FilesTab, type TorrentFileInfo } from "./FilesTab";

export type { TorrentFileInfo };

export interface TorrentPeerInfo {
  ip?: string;
  addr?: string;
  client?: string;
  progress?: number;
  isSeeder?: boolean;
  downloadSpeed?: number;
  uploadSpeed?: number;
}

export interface TorrentDetails {
  files: TorrentFileInfo[];
  peers: TorrentPeerInfo[];
  trackers: string[];
  numPieces: number;
  pieceLength: number;
  sequential: boolean;
  firstLastPriority: boolean;
}

export const EMPTY_BT_DETAILS: TorrentDetails = {
  files: [],
  peers: [],
  trackers: [],
  numPieces: 0,
  pieceLength: 0,
  sequential: false,
  firstLastPriority: true,
};

interface TorrentTabsPanelProps {
  taskId: string;
  activeTab: "files" | "peers" | "trackers";
  btDetails: TorrentDetails;
  onRefreshDetails: (taskId: string) => Promise<void>;
  onApplyTorrentAction: (taskId: string, action: string, trackerText?: string) => Promise<void>;
}

/**
 * Renders the BitTorrent Files, Peers, and Trackers inspector tabs.
 */
export function TorrentTabsPanel(props: TorrentTabsPanelProps): JSX.Element {
  const [customTrackerInput, setCustomTrackerInput] = createSignal("");

  createEffect(
    on(
      () => props.taskId,
      () => {
        setCustomTrackerInput("");
      }
    )
  );

  const handleAddCustomTrackers = async () => {
    const raw = customTrackerInput();
    if (!raw.trim()) return;
    await props.onApplyTorrentAction(props.taskId, "add_trackers", raw);
    setCustomTrackerInput("");
  };

  return (
    <>
      <Show when={props.activeTab === "files"}>
        <FilesTab
          taskId={props.taskId}
          files={props.btDetails.files}
          onRefreshDetails={props.onRefreshDetails}
        />
      </Show>

      <Show when={props.activeTab === "peers"}>
        <div class="space-y-2.5">
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Connected Peers ({props.btDetails.peers ? props.btDetails.peers.length : 0})
          </div>
          <Show when={!props.btDetails.peers || props.btDetails.peers.length === 0}>
            <div class="text-xs text-slate-500 font-mono text-center py-8">
              Discovering BitTorrent peers via DHT and trackers...
            </div>
          </Show>
          <div class="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1 scrollbar-thin">
            <For each={props.btDetails.peers || []}>
              {(peer) => {
                const peerAddr = () => peer.ip || peer.addr || "Unknown Peer";
                const peerProgress = () =>
                  typeof peer.progress === "number" && isFinite(peer.progress)
                    ? Math.min(100, Math.max(0, peer.progress))
                    : 0;
                return (
                  <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between gap-2 text-xs font-mono">
                    <div class="min-w-0">
                      <div class="text-slate-200 font-bold truncate">{peerAddr()}</div>
                      <div class="text-[10px] text-slate-400 truncate">
                        {peer.client || "BitTorrent Peer"}
                      </div>
                    </div>
                    <div class="text-right shrink-0 flex flex-col items-end gap-1">
                      <Show
                        when={peer.isSeeder}
                        fallback={
                          <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                            Peer
                          </span>
                        }
                      >
                        <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          Seeder
                        </span>
                      </Show>
                      <div class="text-[10px] text-slate-300 font-bold">
                        {peerProgress().toFixed(1)}%
                      </div>
                    </div>
                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      <Show when={props.activeTab === "trackers"}>
        <div class="space-y-3">
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            BitTorrent Trackers ({props.btDetails.trackers ? props.btDetails.trackers.length : 0})
          </div>

          <div class="bg-slate-900/60 border border-slate-800/80 p-3 rounded-2xl space-y-2">
            <label class="block text-[10px] font-bold text-slate-400 uppercase">
              Add Extra Trackers (one per line)
            </label>
            <textarea
              rows={2}
              value={customTrackerInput()}
              onInput={(e) => setCustomTrackerInput(e.currentTarget.value)}
              placeholder="udp://tracker.opentrackr.org:1337/announce"
              class="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-200 outline-none"
            />
            <button
              type="button"
              onClick={() => void handleAddCustomTrackers()}
              class="w-full py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
            >
              + Add Trackers
            </button>
          </div>

          <div class="space-y-1.5">
            <div class="text-[10px] font-bold text-slate-500 uppercase">Active Trackers</div>
            <div class="max-h-64 overflow-y-auto space-y-1 pr-1 scrollbar-thin">
              <For each={props.btDetails.trackers || []}>
                {(tr) => (
                  <div
                    class="px-2.5 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800/80 text-[10px] font-mono text-slate-300 truncate flex items-center gap-1.5"
                    title={tr}
                  >
                    <span class="text-indigo-400 shrink-0">{Icons.antenna("w-3 h-3")}</span>
                    <span class="truncate">{tr}</span>
                  </div>
                )}
              </For>
            </div>
          </div>
        </div>
      </Show>
    </>
  );
}
