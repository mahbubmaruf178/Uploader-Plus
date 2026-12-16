import { signal } from "@/lib/signal";
import type { ScheduleConfig, ScheduleRule, ScheduleStatus, SchedulerFeedback } from "./types";

export const schedulerConfigSignal = signal<ScheduleConfig>({ enabled: false, rules: [] });
export const schedulerEvaluationSignal = signal<ScheduleStatus | null>(null);
export const schedulerLoadingSignal = signal<boolean>(true);
export const schedulerLoadedSignal = signal<boolean>(false);
export const schedulerDirtySignal = signal<boolean>(false);
export const schedulerSavingSignal = signal<boolean>(false);
export const schedulerFeedbackSignal = signal<SchedulerFeedback | null>(null);

export function setSchedulerConfig(
  updater: ScheduleConfig | ((prev: ScheduleConfig) => ScheduleConfig),
  markDirty = true
): void {
  const next =
    typeof updater === "function" ? updater(schedulerConfigSignal.value) : updater;
  schedulerConfigSignal.value = next;
  if (markDirty) schedulerDirtySignal.value = true;
}

export function normalizeScheduleConfig(raw: any): ScheduleConfig {
  return {
    enabled: Boolean(raw.enabled),
    rules: Array.isArray(raw.rules) ? raw.rules : [],
  };
}

export function createDefaultRule(count: number): ScheduleRule {
  return {
    id: `rule_${Date.now()}`,
    name: `Schedule Window ${count + 1}`,
    enabled: true,
    days: [],
    start_time: "09:00",
    end_time: "18:00",
    action: "throttle",
    download_limit_kbps: 2048,
    upload_limit_kbps: 512,
    max_active_downloads: 3,
  };
}

export function buildOvernightPresetConfig(): ScheduleConfig {
  const night: ScheduleRule = {
    id: "preset_night_full",
    name: "Overnight Full Speed",
    enabled: true,
    days: [],
    start_time: "23:00",
    end_time: "07:00",
    action: "unlimited",
    download_limit_kbps: 0,
    upload_limit_kbps: 0,
    max_active_downloads: 8,
  };
  const day: ScheduleRule = {
    id: "preset_day_throttle",
    name: "Daytime Throttle",
    enabled: true,
    days: [],
    start_time: "07:00",
    end_time: "23:00",
    action: "throttle",
    download_limit_kbps: 2048,
    upload_limit_kbps: 512,
    max_active_downloads: 3,
  };
  return { enabled: true, rules: [night, day] };
}

export function toggleDayInRule(rule: ScheduleRule, day: number): ScheduleRule {
  const days = Array.isArray(rule.days) ? [...rule.days] : [];
  const exists = days.includes(day);
  const nextDays = exists ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
  return { ...rule, days: nextDays };
}

export function scheduleClearOkFeedback(): void {
  setTimeout(() => {
    if (schedulerFeedbackSignal.value?.type === "ok") {
      schedulerFeedbackSignal.value = null;
    }
  }, 3500);
}
