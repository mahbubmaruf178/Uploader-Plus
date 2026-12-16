import { onCleanup, onMount } from "solid-js";
import ws from "@/lib/ws";
import {
  buildOvernightPresetConfig,
  createDefaultRule,
  normalizeScheduleConfig,
  scheduleClearOkFeedback,
  schedulerConfigSignal,
  schedulerDirtySignal,
  schedulerEvaluationSignal,
  schedulerFeedbackSignal,
  schedulerLoadedSignal,
  schedulerLoadingSignal,
  schedulerSavingSignal,
  setSchedulerConfig,
  toggleDayInRule,
} from "./schedulerState";
import type { ScheduleRule } from "./types";

async function loadSchedule(force = false): Promise<void> {
  if (!force && schedulerLoadedSignal.value && schedulerDirtySignal.value) {
    schedulerLoadingSignal.value = false;
    return;
  }
  if (!schedulerLoadedSignal.value) schedulerLoadingSignal.value = true;
  try {
    const res = await ws.request("scheduler/get", {});
    if (res?.status === "ok") {
      if (res.config && (!schedulerDirtySignal.value || force)) {
        setSchedulerConfig(normalizeScheduleConfig(res.config), false);
        schedulerLoadedSignal.value = true;
      }
      if (res.evaluation) schedulerEvaluationSignal.value = res.evaluation;
    }
  } catch (err) {
    console.error("Failed to load bandwidth schedule:", err);
  } finally {
    schedulerLoadingSignal.value = false;
  }
}

function applySaveSuccess(res: any): void {
  schedulerDirtySignal.value = false;
  schedulerLoadedSignal.value = true;
  if (res.config) setSchedulerConfig(res.config, false);
  if (res.evaluation) schedulerEvaluationSignal.value = res.evaluation;
  schedulerFeedbackSignal.value = { type: "ok", text: res.message || "Schedule saved & applied" };
  scheduleClearOkFeedback();
}

async function saveSchedule(): Promise<void> {
  schedulerSavingSignal.value = true;
  schedulerFeedbackSignal.value = null;
  try {
    const res = await ws.request("scheduler/save", schedulerConfigSignal.value);
    if (res?.status === "ok") applySaveSuccess(res);
    else schedulerFeedbackSignal.value = { type: "error", text: res?.message || "Failed to save schedule" };
  } catch (err: any) {
    schedulerFeedbackSignal.value = { type: "error", text: err?.message || "Failed to save schedule" };
  } finally {
    schedulerSavingSignal.value = false;
  }
}

function registerSchedulerListeners(): () => void {
  const handleOpen = () => void loadSchedule();
  const handleStatus = (msg: any) => {
    if (msg?.evaluation) schedulerEvaluationSignal.value = msg.evaluation;
  };
  const handleUpdated = (msg: any) => {
    if (msg?.config && !schedulerDirtySignal.value) {
      setSchedulerConfig(normalizeScheduleConfig(msg.config), false);
    }
    if (msg?.evaluation) schedulerEvaluationSignal.value = msg.evaluation;
  };
  ws.on("ws/open", handleOpen);
  ws.on("scheduler/status", handleStatus);
  ws.on("scheduler/updated", handleUpdated);
  return () => {
    ws.off("ws/open", handleOpen);
    ws.off("scheduler/status", handleStatus);
    ws.off("scheduler/updated", handleUpdated);
  };
}

function useSchedulerWsSync(): void {
  onMount(() => {
    if ((ws.socket && ws.socket.readyState === WebSocket.OPEN) || !schedulerLoadedSignal.value) {
      void loadSchedule();
    }
    onCleanup(registerSchedulerListeners());
  });
}

function addRule(): void {
  const next = createDefaultRule(schedulerConfigSignal.value.rules.length);
  setSchedulerConfig((prev) => ({ ...prev, rules: [...prev.rules, next] }));
}

function applyOvernightPreset(): void {
  setSchedulerConfig(buildOvernightPresetConfig());
}

function updateRule(idx: number, patch: Partial<ScheduleRule>): void {
  setSchedulerConfig((prev) => ({
    ...prev,
    rules: prev.rules.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
  }));
}

function toggleRuleDay(idx: number, day: number): void {
  setSchedulerConfig((prev) => ({
    ...prev,
    rules: prev.rules.map((r, i) => (i === idx ? toggleDayInRule(r, day) : r)),
  }));
}

function removeRule(idx: number): void {
  setSchedulerConfig((prev) => ({
    ...prev,
    rules: prev.rules.filter((_, i) => i !== idx),
  }));
}

export function useBandwidthScheduler() {
  useSchedulerWsSync();
  return {
    config: () => schedulerConfigSignal.value,
    setEnabled: (enabled: boolean) => setSchedulerConfig((prev) => ({ ...prev, enabled })),
    evaluation: () => schedulerEvaluationSignal.value,
    loading: () => schedulerLoadingSignal.value,
    saving: () => schedulerSavingSignal.value,
    feedback: () => schedulerFeedbackSignal.value,
    saveSchedule,
    addRule,
    applyOvernightPreset,
    updateRule,
    toggleRuleDay,
    removeRule,
  };
}

export type BandwidthSchedulerController = ReturnType<typeof useBandwidthScheduler>;
