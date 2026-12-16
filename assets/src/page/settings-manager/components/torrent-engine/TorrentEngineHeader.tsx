import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { AppSettings } from "@/types/app";
import {
  isDirtySignal,
  restartApplication,
  restartRequiredSignal,
  restartingAppSignal,
  runtimeBitTorrentEnabledSignal,
  settingsSignal,
  updateDraftField,
} from "../../signals";
import { SettingMeta } from "../../helpers";

export function TorrentEngineHeader(): JSX.Element {
  return (
    <div class="flex items-start justify-between pb-4 border-b border-slate-800">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
          {Icons.magnet("w-5 h-5")}
        </div>
        <div>
          <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">BitTorrent Engine Configuration</h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Enable or disable the BitTorrent client, P2P protocols, peer limits, and trackers
          </p>
        </div>
      </div>
      <span
        class={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border shrink-0 ${
          runtimeBitTorrentEnabledSignal.value
            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
            : "bg-slate-800/80 text-slate-400 border-slate-700/80"
        }`}
      >
        {runtimeBitTorrentEnabledSignal.value ? "Engine Active" : "Engine Off"}
      </span>
    </div>
  );
}

export function MasterEnableToggle(props: { checked: boolean }): JSX.Element {
  return (
    <div class="bg-slate-900/70 border border-slate-800/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="space-y-1">
        <div class="flex items-center gap-2 flex-wrap">
          <label class="font-bold text-slate-100 text-xs sm:text-sm">Enable BitTorrent Engine</label>
          <SettingMeta tomlKey="EnableBitTorrent" def="true" range="true | false" note="Takes effect on restart" />
        </div>
        <p class="text-[11px] text-slate-400 leading-relaxed">
          Turn OFF if you only use HTTP/Video downloads and Cloud uploads. Disabling stops P2P
          sockets, DHT/peer background traffic, and lowers idle RAM usage.
        </p>
      </div>
      <label class="relative inline-flex items-center cursor-pointer shrink-0">
        <input
          type="checkbox"
          checked={props.checked}
          onChange={(e) => updateDraftField("EnableBitTorrent", e.currentTarget.checked)}
          class="sr-only peer"
        />
        <div class="w-12 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
      </label>
    </div>
  );
}

function RestartActionButton(props: { draft: AppSettings }): JSX.Element {
  const needsRestart = () =>
    isDirtySignal.value ||
    restartRequiredSignal.value ||
    Boolean(settingsSignal.value && props.draft.EnableBitTorrent !== settingsSignal.value.EnableBitTorrent);
  const triggerRestart = () =>
    void restartApplication({ saveFirst: true, reason: "Applying updated BitTorrent engine configuration" });

  return (
    <Show when={needsRestart()}>
      <button
        type="button"
        disabled={restartingAppSignal.value}
        onClick={triggerRestart}
        class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all shrink-0 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
      >
        {Icons.refresh("w-3.5 h-3.5")}
        <span>{isDirtySignal.value ? "Save & Restart App" : "Restart App Now"}</span>
      </button>
    </Show>
  );
}

export function RestartNoticeBanner(props: { draft: AppSettings }): JSX.Element {
  return (
    <div class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="flex items-center gap-2.5">
        <span class="shrink-0 text-amber-400">{Icons.alert("w-4 h-4")}</span>
        <span>
          {restartRequiredSignal.value
            ? "BitTorrent settings were saved and require a quick app restart to take effect."
            : "BitTorrent engine changes take effect after restarting Uploader Plus."}
        </span>
      </div>
      <RestartActionButton draft={props.draft} />
    </div>
  );
}
