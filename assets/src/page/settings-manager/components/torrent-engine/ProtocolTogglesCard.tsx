import { For, type JSX } from "solid-js";
import type { AppSettings } from "@/types/app";
import { updateDraftField } from "../../signals";
import { SettingMeta } from "../../helpers";

interface ProtocolTileDef {
  field: keyof AppSettings;
  title: string;
  subtitle: string;
  description: string;
  def: string;
  isTrueDefault: boolean;
}

const PROTOCOL_TILES: ProtocolTileDef[] = [
  { field: "EnableDHT", title: "DHT (Mainline)", subtitle: "Trackerless discovery", def: "false", isTrueDefault: false, description: "Disabled by default to reduce background UDP socket wakeups when idle." },
  { field: "EnableUTP", title: "uTP Protocol", subtitle: "Micro Transport over UDP", def: "false", isTrueDefault: false, description: "Set to false (recommended) to disable CGO timers and run pure TCP." },
  { field: "EnablePEX", title: "PEX (Peer Exchange)", subtitle: "Discover via peers", def: "true", isTrueDefault: true, description: "Exchange peer lists directly between connected swarm peers." },
  { field: "EnableUPnP", title: "UPnP Port Forward", subtitle: "Router NAT traversal", def: "true", isTrueDefault: true, description: "Automatic router port-forwarding for inbound peer connections." },
];

function ProtocolToggleTile(props: { def: ProtocolTileDef; draft: AppSettings }): JSX.Element {
  const checked = () =>
    props.def.isTrueDefault ? props.draft[props.def.field] !== false : props.draft[props.def.field] === true;
  return (
    <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 flex flex-col justify-between gap-2.5">
      <div class="flex items-center justify-between">
        <div>
          <span class="font-bold text-slate-200 block">{props.def.title}</span>
          <span class="text-[10px] text-slate-400">{props.def.subtitle}</span>
        </div>
        <label class="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
          <input
            type="checkbox"
            checked={checked()}
            onChange={(e) => updateDraftField(String(props.def.field), e.currentTarget.checked)}
            class="sr-only peer"
          />
          <div class="w-9 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
        </label>
      </div>
      <p class="text-[10px] text-slate-500 leading-snug">{props.def.description}</p>
      <SettingMeta tomlKey={String(props.def.field)} def={props.def.def} range="true | false" />
    </div>
  );
}

export function ProtocolTogglesCard(props: { draft: AppSettings }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 md:col-span-2">
      <div class="flex items-center justify-between">
        <label class="font-bold text-slate-200 block">Swarm Discovery &amp; Peer Protocols</label>
        <span class="text-[10px] text-slate-400 font-medium">P2P Network Stack</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        <For each={PROTOCOL_TILES}>
          {(def) => <ProtocolToggleTile def={def} draft={props.draft} />}
        </For>
      </div>
    </div>
  );
}

export function SeedingToggleCard(props: { allowSeeding: boolean }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2 md:col-span-2">
      <div class="flex items-center justify-between">
        <div>
          <div class="flex items-center gap-2">
            <label class="font-bold text-slate-200 block">Allow Seeding / Swarm Upload</label>
            <SettingMeta tomlKey="AllowSeeding" def="true" range="true | false" note="Upload after 100%" />
          </div>
          <p class="text-[11px] text-slate-400 mt-0.5">
            Continue uploading blocks to the swarm after a torrent reaches 100% completion. If
            disabled, torrents will cease uploading once downloaded.
          </p>
        </div>
        <label class="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
          <input
            type="checkbox"
            checked={props.allowSeeding}
            onChange={(e) => updateDraftField("AllowSeeding", e.currentTarget.checked)}
            class="sr-only peer"
          />
          <div class="w-11 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
        </label>
      </div>
    </div>
  );
}
