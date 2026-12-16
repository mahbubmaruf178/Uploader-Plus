import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  draftSettingsSignal,
  settingsSignal,
  updateDraftField,
  isDirtySignal,
  runtimeBitTorrentEnabledSignal,
  restartRequiredSignal,
  restartingAppSignal,
  restartApplication,
} from "../signals";
import { POPULAR_TRACKERS, SettingMeta } from "../helpers";

const PEER_PRESETS = [30, 50, 80, 120, 200, 300];

export default function TorrentEngineSettings(): JSX.Element {
  const handleAddPopularTrackers = () => {
    const draft = draftSettingsSignal.value;
    if (!draft) return;
    const current = draft.CustomTrackers
      ? draft.CustomTrackers.split("\n")
          .map((t) => t.trim())
          .filter(Boolean)
      : [];
    const merged = Array.from(new Set([...current, ...POPULAR_TRACKERS]));
    updateDraftField("CustomTrackers", merged.join("\n"));
  };

  return (
    <Show when={draftSettingsSignal.value}>
      {(draft) => (
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
          {/* Section Header */}
          <div class="flex items-start justify-between pb-4 border-b border-slate-800">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
                {Icons.magnet("w-5 h-5")}
              </div>
              <div>
                <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                  BitTorrent Engine Configuration
                </h2>
                <p class="text-xs text-slate-400 mt-0.5">
                  Enable or disable the BitTorrent client, P2P protocols, peer limits, and trackers
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <span
                class={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border ${
                  runtimeBitTorrentEnabledSignal.value
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                    : "bg-slate-800/80 text-slate-400 border-slate-700/80"
                }`}
              >
                {runtimeBitTorrentEnabledSignal.value ? "Engine Active" : "Engine Off"}
              </span>
            </div>
          </div>

          {/* Master BitTorrent Engine ON/OFF Toggle */}
          <div class="bg-slate-900/70 border border-slate-800/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="space-y-1">
              <div class="flex items-center gap-2 flex-wrap">
                <label class="font-bold text-slate-100 text-xs sm:text-sm">
                  Enable BitTorrent Engine
                </label>
                <SettingMeta
                  tomlKey="EnableBitTorrent"
                  def="true"
                  range="true | false"
                  note="Takes effect on restart"
                />
              </div>
              <p class="text-[11px] text-slate-400 leading-relaxed">
                Turn OFF if you only use HTTP/Video downloads and Cloud uploads. Disabling stops
                P2P sockets, DHT/peer background traffic, and lowers idle RAM usage.
              </p>
            </div>
            <label class="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={draft().EnableBitTorrent !== false}
                onChange={(e) => updateDraftField("EnableBitTorrent", e.currentTarget.checked)}
                class="sr-only peer"
              />
              <div class="w-12 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
            </label>
          </div>

          {/* Restart Required Action Banner */}
          <div class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="shrink-0 text-amber-400">{Icons.alert("w-4 h-4")}</span>
              <span>
                {restartRequiredSignal.value
                  ? "BitTorrent settings were saved and require a quick app restart to take effect."
                  : "BitTorrent engine changes take effect after restarting Uploader Plus."}
              </span>
            </div>
            <Show
              when={
                isDirtySignal.value ||
                restartRequiredSignal.value ||
                (settingsSignal.value &&
                  draft().EnableBitTorrent !== settingsSignal.value.EnableBitTorrent)
              }
            >
              <button
                type="button"
                disabled={restartingAppSignal.value}
                onClick={() =>
                  void restartApplication({
                    saveFirst: true,
                    reason: "Applying updated BitTorrent engine configuration",
                  })
                }
                class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all shrink-0 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {Icons.refresh("w-3.5 h-3.5")}
                <span>{isDirtySignal.value ? "Save & Restart App" : "Restart App Now"}</span>
              </button>
            </Show>
          </div>

          {/* Settings Grid */}
          <div
            class={`grid grid-cols-1 md:grid-cols-2 gap-5 text-xs transition-opacity ${
              draft().EnableBitTorrent === false ? "opacity-45 pointer-events-none select-none" : ""
            }`}
          >
            {/* 1. Listening Port */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between">
                <label class="font-bold text-slate-200 block">Incoming Peer Port</label>
                <span class="text-[10px] text-slate-400 font-mono">0 = Random Port</span>
              </div>
              <p class="text-[11px] text-slate-400 leading-relaxed">
                Listening TCP/UDP port for incoming BitTorrent peer connections. Set to 0 for random
                dynamic port assignment.
              </p>
              <div class="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={65535}
                  value={draft().TorrentPort ?? ""}
                  onInput={(e) => {
                    const raw = e.currentTarget.value;
                    if (raw === "") {
                      updateDraftField("TorrentPort", "");
                      return;
                    }
                    const parsed = Number(raw);
                    if (!Number.isNaN(parsed)) {
                      updateDraftField("TorrentPort", parsed);
                    }
                  }}
                  onBlur={(e) => {
                    const parsed = Number(e.currentTarget.value);
                    updateDraftField(
                      "TorrentPort",
                      Number.isFinite(parsed) && parsed >= 0
                        ? Math.max(0, Math.min(65535, Math.round(parsed)))
                        : 0
                    );
                  }}
                  class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono font-bold focus:border-indigo-500 outline-none"
                  placeholder="0 (Random)"
                />
                <button
                  type="button"
                  onClick={() => updateDraftField("TorrentPort", 0)}
                  class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs whitespace-nowrap cursor-pointer transition-colors"
                >
                  Set Random (0)
                </button>
              </div>
              <SettingMeta
                tomlKey="TorrentPort"
                def="0 (dynamic)"
                range="Min: 0 | Max: 65535"
                note="0 = random OS port assignment"
              />
            </div>

            {/* 2. Max Active Peers per Torrent */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between">
                <div>
                  <label class="font-bold text-slate-200 block">Max Established Peers</label>
                  <span class="text-[11px] text-slate-400">
                    Connected peers per active torrent task
                  </span>
                </div>
                <span class="text-sm font-mono font-bold text-indigo-400 px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800">
                  {draft().MaxPeersPerTorrent || 80} peers
                </span>
              </div>
              <div class="flex items-center gap-3">
                <span class="text-[10px] text-slate-500 font-mono">20</span>
                <input
                  type="range"
                  min={20}
                  max={300}
                  step={5}
                  value={draft().MaxPeersPerTorrent || 80}
                  onInput={(e) =>
                    updateDraftField("MaxPeersPerTorrent", Number(e.currentTarget.value))
                  }
                  class="w-full accent-indigo-500 cursor-pointer"
                />
                <span class="text-[10px] text-slate-500 font-mono">300</span>
              </div>
              {/* Presets */}
              <div class="flex items-center gap-1.5 pt-1">
                <span class="text-[10px] text-slate-500 font-semibold mr-1">Presets:</span>
                <For each={PEER_PRESETS}>
                  {(peerVal) => (
                    <button
                      type="button"
                      onClick={() => updateDraftField("MaxPeersPerTorrent", peerVal)}
                      class={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                        (draft().MaxPeersPerTorrent || 80) === peerVal
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                      }`}
                    >
                      {peerVal}
                      {peerVal === 80 ? " (Def)" : ""}
                    </button>
                  )}
                </For>
              </div>
              <SettingMeta
                tomlKey="MaxPeersPerTorrent"
                def="80"
                range="Min: 20 | Max: 300"
                note="Client swarm ceiling"
              />
            </div>

            {/* 3. Swarm Discovery Protocol Toggles (DHT, uTP, PEX, UPnP) */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 md:col-span-2">
              <div class="flex items-center justify-between">
                <label class="font-bold text-slate-200 block">
                  Swarm Discovery &amp; Peer Protocols
                </label>
                <span class="text-[10px] text-slate-400 font-medium">P2P Network Stack</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                {/* DHT */}
                <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 flex flex-col justify-between gap-2.5">
                  <div class="flex items-center justify-between">
                    <div>
                      <span class="font-bold text-slate-200 block">DHT (Mainline)</span>
                      <span class="text-[10px] text-slate-400">Trackerless discovery</span>
                    </div>
                    <label class="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                      <input
                        type="checkbox"
                        checked={draft().EnableDHT === true}
                        onChange={(e) => updateDraftField("EnableDHT", e.currentTarget.checked)}
                        class="sr-only peer"
                      />
                      <div class="w-9 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
                    </label>
                  </div>
                  <p class="text-[10px] text-slate-500 leading-snug">
                    Disabled by default to reduce background UDP socket wakeups when idle.
                  </p>
                  <SettingMeta tomlKey="EnableDHT" def="false" range="true | false" />
                </div>

                {/* uTP */}
                <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 flex flex-col justify-between gap-2.5">
                  <div class="flex items-center justify-between">
                    <div>
                      <span class="font-bold text-slate-200 block">uTP Protocol</span>
                      <span class="text-[10px] text-slate-400">Micro Transport over UDP</span>
                    </div>
                    <label class="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                      <input
                        type="checkbox"
                        checked={draft().EnableUTP === true}
                        onChange={(e) => updateDraftField("EnableUTP", e.currentTarget.checked)}
                        class="sr-only peer"
                      />
                      <div class="w-9 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
                    </label>
                  </div>
                  <p class="text-[10px] text-slate-500 leading-snug">
                    Set to false (recommended) to disable CGO timers and run pure TCP.
                  </p>
                  <SettingMeta tomlKey="EnableUTP" def="false" range="true | false" />
                </div>

                {/* PEX */}
                <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 flex flex-col justify-between gap-2.5">
                  <div class="flex items-center justify-between">
                    <div>
                      <span class="font-bold text-slate-200 block">PEX (Peer Exchange)</span>
                      <span class="text-[10px] text-slate-400">Discover via peers</span>
                    </div>
                    <label class="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                      <input
                        type="checkbox"
                        checked={draft().EnablePEX !== false}
                        onChange={(e) => updateDraftField("EnablePEX", e.currentTarget.checked)}
                        class="sr-only peer"
                      />
                      <div class="w-9 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
                    </label>
                  </div>
                  <p class="text-[10px] text-slate-500 leading-snug">
                    Exchange peer lists directly between connected swarm peers.
                  </p>
                  <SettingMeta tomlKey="EnablePEX" def="true" range="true | false" />
                </div>

                {/* UPnP */}
                <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 flex flex-col justify-between gap-2.5">
                  <div class="flex items-center justify-between">
                    <div>
                      <span class="font-bold text-slate-200 block">UPnP Port Forward</span>
                      <span class="text-[10px] text-slate-400">Router NAT traversal</span>
                    </div>
                    <label class="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                      <input
                        type="checkbox"
                        checked={draft().EnableUPnP !== false}
                        onChange={(e) => updateDraftField("EnableUPnP", e.currentTarget.checked)}
                        class="sr-only peer"
                      />
                      <div class="w-9 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
                    </label>
                  </div>
                  <p class="text-[10px] text-slate-500 leading-snug">
                    Automatic router port-forwarding for inbound peer connections.
                  </p>
                  <SettingMeta tomlKey="EnableUPnP" def="true" range="true | false" />
                </div>
              </div>
            </div>

            {/* 4. Seeding & Swarm Uploading Toggle */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2 md:col-span-2">
              <div class="flex items-center justify-between">
                <div>
                  <div class="flex items-center gap-2">
                    <label class="font-bold text-slate-200 block">
                      Allow Seeding / Swarm Upload
                    </label>
                    <SettingMeta
                      tomlKey="AllowSeeding"
                      def="true"
                      range="true | false"
                      note="Upload after 100%"
                    />
                  </div>
                  <p class="text-[11px] text-slate-400 mt-0.5">
                    Continue uploading blocks to the swarm after a torrent reaches 100% completion.
                    If disabled, torrents will cease uploading once downloaded.
                  </p>
                </div>
                <label class="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                  <input
                    type="checkbox"
                    checked={draft().AllowSeeding === true}
                    onChange={(e) => updateDraftField("AllowSeeding", e.currentTarget.checked)}
                    class="sr-only peer"
                  />
                  <div class="w-11 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
                </label>
              </div>
            </div>

            {/* 5. Custom Trackers List */}
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 md:col-span-2">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div class="flex items-center gap-2">
                    <label class="font-bold text-slate-200 block">
                      Default / Custom Public Trackers
                    </label>
                    <SettingMeta
                      tomlKey="CustomTrackers"
                      def="'' (empty)"
                      range="Valid tracker URL list"
                    />
                  </div>
                  <p class="text-[11px] text-slate-400 mt-0.5">
                    Extra newline-separated tracker URLs to append to all torrent downloads to boost
                    peer discovery. One announce URL per line.
                  </p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleAddPopularTrackers}
                    class="px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {Icons.plus("w-3.5 h-3.5")}
                    <span>Add Popular Trackers</span>
                  </button>
                  <Show when={draft().CustomTrackers}>
                    <button
                      type="button"
                      onClick={() => updateDraftField("CustomTrackers", "")}
                      class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-semibold transition-all cursor-pointer"
                    >
                      Clear
                    </button>
                  </Show>
                </div>
              </div>
              <textarea
                rows={4}
                value={draft().CustomTrackers || ""}
                onInput={(e) => updateDraftField("CustomTrackers", e.currentTarget.value)}
                class="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-[11px] focus:border-indigo-500 outline-none resize-y scrollbar-thin"
                placeholder={
                  "udp://tracker.opentrackr.org:1337/announce\nudp://open.stealth.si:80/announce"
                }
              />
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
