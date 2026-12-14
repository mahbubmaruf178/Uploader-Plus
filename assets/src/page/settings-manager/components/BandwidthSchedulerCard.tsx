import { For, Show, onCleanup, onMount, type JSX } from "solid-js";
import { signal } from "@/lib/signal";
import ws from "@/lib/ws";
import { Icons } from "@/components/Icons";
import { formatSpeed } from "../helpers";

export interface ScheduleRule {
  id: string;
  name: string;
  enabled: boolean;
  days: number[];
  start_time: string;
  end_time: string;
  action: "throttle" | "unlimited" | "pause" | "resume";
  download_limit_kbps: number;
  upload_limit_kbps: number;
  max_active_downloads: number;
}

export interface ScheduleConfig {
  enabled: boolean;
  rules: ScheduleRule[];
}

export interface ScheduleStatus {
  enabled: boolean;
  active_rule_id?: string;
  active_rule_name?: string;
  applied_action: string;
  applied_dl_bytes_per_sec: number;
  applied_ul_bytes_per_sec: number;
  applied_max_active_dl: number;
  paused_by_schedule: boolean;
  last_evaluated_at?: string;
}

const DAY_LABELS = [
  { id: 0, label: "Sun" },
  { id: 1, label: "Mon" },
  { id: 2, label: "Tue" },
  { id: 3, label: "Wed" },
  { id: 4, label: "Thu" },
  { id: 5, label: "Fri" },
  { id: 6, label: "Sat" },
];

const ACTION_OPTIONS: Array<{ value: ScheduleRule["action"]; label: string }> = [
  { value: "throttle", label: "Throttle Speed" },
  { value: "unlimited", label: "Full Speed (Unlimited)" },
  { value: "pause", label: "Pause Download Queue" },
  { value: "resume", label: "Resume Download Queue" },
];

const schedulerConfigSignal = signal<ScheduleConfig>({ enabled: false, rules: [] });
const schedulerEvaluationSignal = signal<ScheduleStatus | null>(null);
const schedulerLoadingSignal = signal<boolean>(true);
const schedulerLoadedSignal = signal<boolean>(false);
const schedulerDirtySignal = signal<boolean>(false);
const schedulerSavingSignal = signal<boolean>(false);
const schedulerFeedbackSignal = signal<{ type: "ok" | "error"; text: string } | null>(null);

export default function BandwidthSchedulerCard(): JSX.Element {
  const config = () => schedulerConfigSignal.value;
  const setConfig = (
    updater: ScheduleConfig | ((prev: ScheduleConfig) => ScheduleConfig),
    markDirty = true
  ) => {
    const next =
      typeof updater === "function" ? updater(schedulerConfigSignal.value) : updater;
    schedulerConfigSignal.value = next;
    if (markDirty) schedulerDirtySignal.value = true;
  };
  const evaluation = () => schedulerEvaluationSignal.value;
  const loading = () => schedulerLoadingSignal.value;
  const saving = () => schedulerSavingSignal.value;
  const feedback = () => schedulerFeedbackSignal.value;

  const loadSchedule = async (force = false) => {
    if (!force && schedulerLoadedSignal.value && schedulerDirtySignal.value) {
      schedulerLoadingSignal.value = false;
      return;
    }
    if (!schedulerLoadedSignal.value) {
      schedulerLoadingSignal.value = true;
    }
    try {
      const res = await ws.request("scheduler/get", {});
      if (res?.status === "ok") {
        if (res.config && (!schedulerDirtySignal.value || force)) {
          setConfig(
            {
              enabled: Boolean(res.config.enabled),
              rules: Array.isArray(res.config.rules) ? res.config.rules : [],
            },
            false
          );
          schedulerLoadedSignal.value = true;
        }
        if (res.evaluation) {
          schedulerEvaluationSignal.value = res.evaluation;
        }
      }
    } catch (err) {
      console.error("Failed to load bandwidth schedule:", err);
    } finally {
      schedulerLoadingSignal.value = false;
    }
  };

  onMount(() => {
    if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
      void loadSchedule();
    } else if (!schedulerLoadedSignal.value) {
      void loadSchedule();
    }
    const handleOpen = () => {
      void loadSchedule();
    };
    const handleStatus = (msg: any) => {
      if (msg?.evaluation) schedulerEvaluationSignal.value = msg.evaluation;
    };
    const handleUpdated = (msg: any) => {
      if (msg?.config && !schedulerDirtySignal.value) {
        setConfig(
          {
            enabled: Boolean(msg.config.enabled),
            rules: Array.isArray(msg.config.rules) ? msg.config.rules : [],
          },
          false
        );
      }
      if (msg?.evaluation) schedulerEvaluationSignal.value = msg.evaluation;
    };
    ws.on("ws/open", handleOpen);
    ws.on("scheduler/status", handleStatus);
    ws.on("scheduler/updated", handleUpdated);
    onCleanup(() => {
      ws.off("ws/open", handleOpen);
      ws.off("scheduler/status", handleStatus);
      ws.off("scheduler/updated", handleUpdated);
    });
  });

  const saveSchedule = async () => {
    schedulerSavingSignal.value = true;
    schedulerFeedbackSignal.value = null;
    try {
      const res = await ws.request("scheduler/save", config());
      if (res?.status === "ok") {
        schedulerDirtySignal.value = false;
        schedulerLoadedSignal.value = true;
        if (res.config) setConfig(res.config, false);
        if (res.evaluation) schedulerEvaluationSignal.value = res.evaluation;
        schedulerFeedbackSignal.value = {
          type: "ok",
          text: res.message || "Schedule saved & applied",
        };
        setTimeout(() => {
          if (schedulerFeedbackSignal.value?.type === "ok") {
            schedulerFeedbackSignal.value = null;
          }
        }, 3500);
      } else {
        schedulerFeedbackSignal.value = {
          type: "error",
          text: res?.message || "Failed to save schedule",
        };
      }
    } catch (err: any) {
      schedulerFeedbackSignal.value = {
        type: "error",
        text: err?.message || "Failed to save schedule",
      };
    } finally {
      schedulerSavingSignal.value = false;
    }
  };

  const addRule = () => {
    const next: ScheduleRule = {
      id: `rule_${Date.now()}`,
      name: `Schedule Window ${config().rules.length + 1}`,
      enabled: true,
      days: [],
      start_time: "09:00",
      end_time: "18:00",
      action: "throttle",
      download_limit_kbps: 2048,
      upload_limit_kbps: 512,
      max_active_downloads: 3,
    };
    setConfig((prev) => ({ ...prev, rules: [...prev.rules, next] }));
  };

  const applyOvernightPreset = () => {
    setConfig({
      enabled: true,
      rules: [
        {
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
        },
        {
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
        },
      ],
    });
  };

  const updateRule = (idx: number, patch: Partial<ScheduleRule>) => {
    setConfig((prev) => ({
      ...prev,
      rules: prev.rules.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    }));
  };

  const toggleRuleDay = (idx: number, day: number) => {
    setConfig((prev) => ({
      ...prev,
      rules: prev.rules.map((r, i) => {
        if (i !== idx) return r;
        const days = Array.isArray(r.days) ? [...r.days] : [];
        const exists = days.includes(day);
        return {
          ...r,
          days: exists ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b),
        };
      }),
    }));
  };

  const removeRule = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      rules: prev.rules.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-5">
      {/* Header */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
            {Icons.clock("w-5 h-5")}
          </div>
          <div>
            <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
              Bandwidth &amp; Queue Scheduler
            </h2>
            <p class="text-xs text-slate-400 mt-0.5">
              Schedule speed limits or pause/resume windows (supports overnight ranges like 23:00–07:00)
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2.5 flex-wrap">
          <label class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config().enabled}
              onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.currentTarget.checked }))}
              class="accent-indigo-500 w-3.5 h-3.5 cursor-pointer"
            />
            <span class="text-xs font-bold text-slate-200">
              {config().enabled ? "Scheduler Enabled" : "Scheduler Disabled"}
            </span>
          </label>
          <button
            type="button"
            onClick={() => void saveSchedule()}
            disabled={saving()}
            class="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50"
          >
            {saving() ? "Saving..." : "Save Schedule"}
          </button>
        </div>
      </div>

      {/* Live Status Bar */}
      <Show when={evaluation()}>
        {(ev) => (
          <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800/80 text-xs">
            <div class="flex items-center gap-2">
              <span
                class={`w-2 h-2 rounded-full ${
                  ev().enabled && ev().active_rule_id
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-slate-500"
                }`}
              />
              <span class="text-slate-400 font-medium">Active Window:</span>
              <span class="font-bold text-white">
                {ev().enabled && ev().active_rule_name
                  ? `${ev().active_rule_name} (${ev().applied_action})`
                  : "Default Settings"}
              </span>
            </div>
            <div class="flex items-center gap-3 text-[11px] font-mono text-slate-300">
              <span>DL: {formatSpeed(ev().applied_dl_bytes_per_sec || 0)}</span>
              <span>UL: {formatSpeed(ev().applied_ul_bytes_per_sec || 0)}</span>
              <span>Max Active: {ev().applied_max_active_dl || "Default"}</span>
            </div>
          </div>
        )}
      </Show>

      <Show when={feedback()}>
        {(fb) => (
          <div
            class={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              fb().type === "ok"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-300"
            }`}
          >
            {fb().text}
          </div>
        )}
      </Show>

      {/* Toolbar */}
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <button
            type="button"
            onClick={addRule}
            class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold transition-all cursor-pointer"
          >
            + Add Time Window
          </button>
          <button
            type="button"
            onClick={applyOvernightPreset}
            class="px-3 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/25 text-xs font-semibold transition-all cursor-pointer"
          >
            Preset: Night Unlimited / Day Throttle
          </button>
        </div>
        <span class="text-[11px] text-slate-500">
          Empty day selection applies to every day of the week
        </span>
      </div>

      {/* Rules List */}
      <Show
        when={!loading()}
        fallback={<div class="text-xs text-slate-400 py-4 text-center">Loading schedule...</div>}
      >
        <Show
          when={config().rules.length > 0}
          fallback={
            <div class="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
              No schedule windows configured yet. Click{" "}
              <span class="text-slate-200 font-semibold">+ Add Time Window</span> or load the
              overnight preset.
            </div>
          }
        >
          <div class="space-y-3">
            <For each={config().rules}>
              {(rule, idx) => (
                <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 text-xs">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 flex-1 min-w-[200px]">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => updateRule(idx(), { enabled: e.currentTarget.checked })}
                        class="accent-indigo-500 w-3.5 h-3.5 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={rule.name}
                        onInput={(e) => updateRule(idx(), { name: e.currentTarget.value })}
                        placeholder="Rule Name"
                        class="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-indigo-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRule(idx())}
                      class="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 text-[11px] font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={rule.start_time}
                        onInput={(e) => updateRule(idx(), { start_time: e.currentTarget.value })}
                        class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={rule.end_time}
                        onInput={(e) => updateRule(idx(), { end_time: e.currentTarget.value })}
                        class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
                        Action
                      </label>
                      <select
                        value={rule.action}
                        onChange={(e) =>
                          updateRule(idx(), {
                            action: e.currentTarget.value as ScheduleRule["action"],
                          })
                        }
                        class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
                      >
                        <For each={ACTION_OPTIONS}>
                          {(opt) => <option value={opt.value}>{opt.label}</option>}
                        </For>
                      </select>
                    </div>
                    <div>
                      <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
                        Max Active DL (0 = Default)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={rule.max_active_downloads}
                        onInput={(e) =>
                          updateRule(idx(), {
                            max_active_downloads: Math.max(0, Number(e.currentTarget.value) || 0),
                          })
                        }
                        class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <Show when={rule.action === "throttle"}>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
                          Download Limit (KB/s, 0 = Unlimited)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={rule.download_limit_kbps}
                          onInput={(e) =>
                            updateRule(idx(), {
                              download_limit_kbps: Math.max(0, Number(e.currentTarget.value) || 0),
                            })
                          }
                          class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-xs text-amber-300 outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label class="text-[10px] uppercase tracking-wider text-slate-400 font-bold block mb-1">
                          Upload Limit (KB/s, 0 = Unlimited)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={rule.upload_limit_kbps}
                          onInput={(e) =>
                            updateRule(idx(), {
                              upload_limit_kbps: Math.max(0, Number(e.currentTarget.value) || 0),
                            })
                          }
                          class="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-xs text-amber-300 outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  </Show>

                  {/* Day-of-week pills */}
                  <div class="flex flex-wrap items-center gap-1.5 pt-1">
                    <span class="text-[10px] text-slate-500 font-semibold mr-1">Days:</span>
                    <For each={DAY_LABELS}>
                      {(d) => {
                        const active = () => (rule.days || []).includes(d.id);
                        return (
                          <button
                            type="button"
                            onClick={() => toggleRuleDay(idx(), d.id)}
                            class={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                              active()
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200"
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      }}
                    </For>
                    <Show when={!rule.days || rule.days.length === 0}>
                      <span class="text-[10px] text-emerald-400/90 ml-1 font-medium">
                        Every Day
                      </span>
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
