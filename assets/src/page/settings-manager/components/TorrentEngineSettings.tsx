import { Show, type JSX } from "solid-js";
import type { AppSettings } from "@/types/app";
import { draftSettingsSignal } from "../signals";
import { RangePresetCard } from "./http-engine/RangePresetCard";
import {
  MasterEnableToggle,
  RestartNoticeBanner,
  TorrentEngineHeader,
} from "./torrent-engine/TorrentEngineHeader";
import { ListeningPortCard } from "./torrent-engine/ListeningPortCard";
import {
  ProtocolTogglesCard,
  SeedingToggleCard,
} from "./torrent-engine/ProtocolTogglesCard";
import { CustomTrackersCard } from "./torrent-engine/CustomTrackersCard";

const PEER_PRESETS = [30, 50, 80, 120, 200, 300];

function TorrentSettingsGrid(props: { draft: AppSettings }): JSX.Element {
  const disabledClass = () =>
    props.draft.EnableBitTorrent === false ? "opacity-45 pointer-events-none select-none" : "";
  return (
    <div class={`grid grid-cols-1 md:grid-cols-2 gap-5 text-xs transition-opacity ${disabledClass()}`}>
      <ListeningPortCard port={props.draft.TorrentPort} />
      <RangePresetCard
        field="MaxPeersPerTorrent" title="Max Established Peers"
        subtitle="Connected peers per active torrent task" unit="peers"
        min={20} max={300} step={5} def={80} presets={PEER_PRESETS}
        description="" note="Client swarm ceiling"
        value={props.draft.MaxPeersPerTorrent || 80}
      />
      <ProtocolTogglesCard draft={props.draft} />
      <SeedingToggleCard allowSeeding={props.draft.AllowSeeding === true} />
      <CustomTrackersCard trackers={props.draft.CustomTrackers} />
    </div>
  );
}

export default function TorrentEngineSettings(): JSX.Element {
  return (
    <Show when={draftSettingsSignal.value}>
      {(draft) => (
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
          <TorrentEngineHeader />
          <MasterEnableToggle checked={draft().EnableBitTorrent !== false} />
          <RestartNoticeBanner draft={draft()} />
          <TorrentSettingsGrid draft={draft()} />
        </div>
      )}
    </Show>
  );
}
