export const SPEED_PRESETS = [
  { label: "Unlimited", dl: 0, ul: 0 },
  { label: "1 MB/s", dl: 1024, ul: 512 },
  { label: "5 MB/s", dl: 5120, ul: 2048 },
  { label: "10 MB/s", dl: 10240, ul: 5120 },
] as const;

export const MAX_ACTIVE_PRESETS = [1, 3, 5, 10] as const;

export function clampMaxActive(val: number): number {
  return Math.max(1, Math.min(50, Math.round(val) || 5));
}
