import { Icons } from "@/components/Icons";
import type { NotificationItem } from "@/types/app";
import { STRUCTURED_EVENT_STYLES } from "./constants";
import type { FriendlyAction, FriendlyTag, StructuredEventStyle } from "./types";

const SEVERITY_BADGE_CLASSES: Record<string, string> = {
  error: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
  success: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
  warn: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
};

export const resolveStructuredStyle = (entry: NotificationItem): StructuredEventStyle => {
  if (entry.type && STRUCTURED_EVENT_STYLES[entry.type]) {
    return STRUCTURED_EVENT_STYLES[entry.type];
  }
  const severity = entry.severity || "info";
  return {
    badgeLabel: String(entry.type).replace(/\./g, " ").toUpperCase(),
    badgeClass:
      SEVERITY_BADGE_CLASSES[severity] ??
      "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30",
    icon: severity === "error" ? Icons.alert : Icons.bell,
    iconBg:
      severity === "error"
        ? "bg-rose-500/10 border-rose-500/25 text-rose-400"
        : "bg-indigo-500/10 border-indigo-500/25 text-indigo-400",
  };
};

export const buildStructuredTags = (host?: string, sizeStr?: string): FriendlyTag[] => {
  const tags: FriendlyTag[] = [];
  if (host) {
    tags.push({
      label: host,
      class: "text-indigo-300 bg-indigo-500/10 border border-indigo-500/25",
    });
  }
  if (sizeStr) {
    tags.push({
      label: sizeStr,
      class: "text-slate-300 bg-slate-800/80 border border-slate-700/60",
    });
  }
  return tags;
};

export const resolveStructuredAction = (entry: NotificationItem): FriendlyAction | null => {
  if (entry.url) {
    return { label: entry.action_label || "Watch Link", url: entry.url };
  }
  if (entry.action_href) {
    return { label: entry.action_label || "Open", href: entry.action_href };
  }
  return null;
};
