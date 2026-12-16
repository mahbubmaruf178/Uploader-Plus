export function clampStatPercent(val: number): number {
  return Math.max(2, Math.min(100, val || 0));
}

export function getStatBarColor(
  value: number,
  warnThreshold: number,
  normalClass: string
): string {
  if (value > 85) return "bg-rose-500";
  if (value > warnThreshold) return "bg-amber-400";
  return normalClass;
}

export function getDiskBarColor(value: number): string {
  if (value > 90) return "bg-rose-500";
  if (value > 75) return "bg-amber-400";
  return "bg-gradient-to-r from-indigo-500 to-emerald-400";
}
