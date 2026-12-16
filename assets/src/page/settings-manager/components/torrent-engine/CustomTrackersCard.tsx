import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { draftSettingsSignal, updateDraftField } from "../../signals";
import { POPULAR_TRACKERS, SettingMeta } from "../../helpers";

function addPopularTrackers(): void {
  const draft = draftSettingsSignal.value;
  if (!draft) return;
  const current = draft.CustomTrackers
    ? draft.CustomTrackers.split("\n").map((t) => t.trim()).filter(Boolean)
    : [];
  const merged = Array.from(new Set([...current, ...POPULAR_TRACKERS]));
  updateDraftField("CustomTrackers", merged.join("\n"));
}

function CustomTrackersActions(props: { hasTrackers: boolean }): JSX.Element {
  return (
    <div class="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={addPopularTrackers}
        class="px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
      >
        {Icons.plus("w-3.5 h-3.5")}
        <span>Add Popular Trackers</span>
      </button>
      <Show when={props.hasTrackers}>
        <button
          type="button"
          onClick={() => updateDraftField("CustomTrackers", "")}
          class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-semibold transition-all cursor-pointer"
        >
          Clear
        </button>
      </Show>
    </div>
  );
}

function CustomTrackersHeader(props: { hasTrackers: boolean }): JSX.Element {
  return (
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div>
        <div class="flex items-center gap-2">
          <label class="font-bold text-slate-200 block">Default / Custom Public Trackers</label>
          <SettingMeta tomlKey="CustomTrackers" def="'' (empty)" range="Valid tracker URL list" />
        </div>
        <p class="text-[11px] text-slate-400 mt-0.5">
          Extra newline-separated tracker URLs to append to all torrent downloads to boost peer
          discovery. One announce URL per line.
        </p>
      </div>
      <CustomTrackersActions hasTrackers={props.hasTrackers} />
    </div>
  );
}

export function CustomTrackersCard(props: { trackers?: string }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 md:col-span-2">
      <CustomTrackersHeader hasTrackers={Boolean(props.trackers)} />
      <textarea
        rows={4}
        value={props.trackers || ""}
        onInput={(e) => updateDraftField("CustomTrackers", e.currentTarget.value)}
        class="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-[11px] focus:border-indigo-500 outline-none resize-y scrollbar-thin"
        placeholder={"udp://tracker.opentrackr.org:1337/announce\nudp://open.stealth.si:80/announce"}
      />
    </div>
  );
}
