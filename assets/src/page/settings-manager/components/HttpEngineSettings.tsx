import { Show, type JSX } from "solid-js";
import type { AppSettings } from "@/types/app";
import { draftSettingsSignal } from "../signals";
import { HttpEngineHeader } from "./http-engine/HttpEngineHeader";
import { RangePresetCard } from "./http-engine/RangePresetCard";
import { DynamicSplittingCard } from "./http-engine/DynamicSplittingCard";
import { UserAgentCard } from "./http-engine/UserAgentCard";
import { TimeoutsCard } from "./http-engine/TimeoutsCard";
import { RetryToleranceCard } from "./http-engine/RetryToleranceCard";

const CONN_PRESETS = [1, 2, 4, 8, 16, 32];
const SEG_PRESETS = [4, 8, 16, 32, 64];

function HttpEngineGrid(props: { draft: AppSettings }): JSX.Element {
  return (
    <div class="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
      <RangePresetCard
        field="DefaultConnections" title="Default Connections per Task"
        subtitle="Parallel TCP byte-range workers per task" unit="conns" min={1} max={32} def={8}
        presets={CONN_PRESETS} note="Higher = speed, lower = saves CPU"
        description="Higher values increase speed on throttled servers; lower values save CPU and network sockets."
        value={props.draft.DefaultConnections || 8}
      />
      <RangePresetCard
        field="MaxSegments" title="Max Segments Ceiling"
        subtitle="Ceiling of dynamic split chunks per task" unit="chunks" min={1} max={64} def={32}
        presets={SEG_PRESETS} note="Dynamic split ceiling"
        description="Maximum ceiling of dynamic split chunks allowed for any single download task."
        value={props.draft.MaxSegments || 32}
      />
      <DynamicSplittingCard draft={props.draft} />
      <UserAgentCard userAgent={props.draft.UserAgent} />
      <TimeoutsCard draft={props.draft} />
      <RetryToleranceCard retry={props.draft.Retry} />
    </div>
  );
}

export default function HttpEngineSettings(): JSX.Element {
  return (
    <Show when={draftSettingsSignal.value}>
      {(draft) => (
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
          <HttpEngineHeader />
          <HttpEngineGrid draft={draft()} />
        </div>
      )}
    </Show>
  );
}
