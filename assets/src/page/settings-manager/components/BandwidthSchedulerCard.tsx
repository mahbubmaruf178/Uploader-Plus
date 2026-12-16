import type { JSX } from "solid-js";
import { useBandwidthScheduler } from "./bandwidth-scheduler/useBandwidthScheduler";
import { SchedulerHeader } from "./bandwidth-scheduler/SchedulerHeader";
import {
  SchedulerFeedbackBanner,
  SchedulerStatusBar,
} from "./bandwidth-scheduler/SchedulerStatusBar";
import { SchedulerToolbar } from "./bandwidth-scheduler/SchedulerToolbar";
import { ScheduleRuleList } from "./bandwidth-scheduler/ScheduleRuleList";

export type { ScheduleRule, ScheduleConfig, ScheduleStatus } from "./bandwidth-scheduler/types";

export default function BandwidthSchedulerCard(): JSX.Element {
  const ctrl = useBandwidthScheduler();

  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-5">
      <SchedulerHeader ctrl={ctrl} />
      <SchedulerStatusBar evaluation={ctrl.evaluation()} />
      <SchedulerFeedbackBanner feedback={ctrl.feedback()} />
      <SchedulerToolbar ctrl={ctrl} />
      <ScheduleRuleList ctrl={ctrl} />
    </div>
  );
}
