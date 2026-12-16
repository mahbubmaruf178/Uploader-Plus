import { getProviderBadge } from "@/lib/providers";
import type { CloudAccountOption } from "./types";

export const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx >= 2 ? 2 : 0)} ${units[idx]}`;
};

export const formatTime = (iso?: string): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
};

export const parseGlobs = (raw: string): string[] =>
  raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export function buildAccountFallback(
  hostname: string,
  title: string
): CloudAccountOption {
  const badge = getProviderBadge(hostname);
  return {
    key: `${hostname}::${title || "__saved__"}`,
    hostname,
    title: title || "",
    label: `${title || badge.label} (${badge.label})`,
  };
}

export function resolveAccountSelection(
  accounts: CloudAccountOption[],
  hostname: string,
  title: string
): { key: string; fallback: CloudAccountOption | null } {
  const match = accounts.find(
    (a) => a.hostname === hostname && (a.title || "") === (title || "")
  );
  if (match) {
    return { key: match.key, fallback: null };
  }
  const fb = buildAccountFallback(hostname, title);
  return { key: fb.key, fallback: fb };
}

export function clampInt(raw: string | number, min: number, max: number, fallback: number): number {
  const n = typeof raw === "number" ? raw : parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
