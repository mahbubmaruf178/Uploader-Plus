import { Show, type JSX } from "solid-js";
import { draftSettingsSignal } from "../signals";
import BandwidthSchedulerCard from "./BandwidthSchedulerCard";
import { BandwidthLimitsHeader } from "./bandwidth-limits/BandwidthLimitsHeader";
import { BandwidthLimitsGrid } from "./bandwidth-limits/BandwidthLimitsGrid";

export default function BandwidthLimitsSettings(): JSX.Element {
  return (
    <Show when={draftSettingsSignal.value}>
      {(draft) => (
        <div class="space-y-6">
          <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
            <BandwidthLimitsHeader />
            <BandwidthLimitsGrid draft={draft()} />
          </div>
          <BandwidthSchedulerCard />
        </div>
      )}
    </Show>
  );
}
