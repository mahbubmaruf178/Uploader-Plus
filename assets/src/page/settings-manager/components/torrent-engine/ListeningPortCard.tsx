import type { JSX } from "solid-js";
import { updateDraftField } from "../../signals";
import { SettingMeta } from "../../helpers";

function handlePortInput(raw: string): void {
  if (raw === "") {
    updateDraftField("TorrentPort", "");
    return;
  }
  const parsed = Number(raw);
  if (!Number.isNaN(parsed)) updateDraftField("TorrentPort", parsed);
}

function handlePortBlur(raw: string): void {
  const parsed = Number(raw);
  const clamped =
    Number.isFinite(parsed) && parsed >= 0 ? Math.max(0, Math.min(65535, Math.round(parsed))) : 0;
  updateDraftField("TorrentPort", clamped);
}

function PortInputRow(props: { port?: number | string }): JSX.Element {
  return (
    <div class="flex items-center gap-2">
      <input
        type="number"
        min={0}
        max={65535}
        value={props.port ?? ""}
        onInput={(e) => handlePortInput(e.currentTarget.value)}
        onBlur={(e) => handlePortBlur(e.currentTarget.value)}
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
  );
}

export function ListeningPortCard(props: { port?: number | string }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
      <div class="flex items-center justify-between">
        <label class="font-bold text-slate-200 block">Incoming Peer Port</label>
        <span class="text-[10px] text-slate-400 font-mono">0 = Random Port</span>
      </div>
      <p class="text-[11px] text-slate-400 leading-relaxed">
        Listening TCP/UDP port for incoming BitTorrent peer connections. Set to 0 for random
        dynamic port assignment.
      </p>
      <PortInputRow port={props.port} />
      <SettingMeta tomlKey="TorrentPort" def="0 (dynamic)" range="Min: 0 | Max: 65535" note="0 = random OS port assignment" />
    </div>
  );
}
