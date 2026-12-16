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

export interface SchedulerFeedback {
  type: "ok" | "error";
  text: string;
}

export const DAY_LABELS = [
  { id: 0, label: "Sun" },
  { id: 1, label: "Mon" },
  { id: 2, label: "Tue" },
  { id: 3, label: "Wed" },
  { id: 4, label: "Thu" },
  { id: 5, label: "Fri" },
  { id: 6, label: "Sat" },
];

export const ACTION_OPTIONS: Array<{ value: ScheduleRule["action"]; label: string }> = [
  { value: "throttle", label: "Throttle Speed" },
  { value: "unlimited", label: "Full Speed (Unlimited)" },
  { value: "pause", label: "Pause Download Queue" },
  { value: "resume", label: "Resume Download Queue" },
];
