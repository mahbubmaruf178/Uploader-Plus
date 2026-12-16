import { Icons } from "@/components/Icons";
import type { NotificationItem } from "@/types/app";
import { parseFriendlyNotification } from "./summaryBuilders";
import type { LevelMeta, NotificationMeta } from "./types";

export const getNotificationMeta = (
  entry: NotificationItem | null | undefined
): NotificationMeta => {
  const parsed = parseFriendlyNotification(entry);
  if (!parsed) {
    return {
      category: "GENERAL",
      label: "NOTIFICATION",
      icon: Icons.bell,
      badge: "bg-slate-800 text-slate-300 border-slate-700",
    };
  }
  return {
    category: parsed.category,
    label: parsed.badgeLabel,
    icon: parsed.icon,
    badge: parsed.badgeClass,
    indicator: parsed.badgeClass.includes("emerald")
      ? "bg-emerald-500"
      : parsed.badgeClass.includes("rose")
        ? "bg-rose-500"
        : "bg-indigo-500",
  };
};

export const getLevelMeta = (level?: string): LevelMeta => {
  const l = (level || "INFO").toUpperCase();
  switch (l) {
    case "ERROR":
    case "ERR":
      return {
        id: "ERROR",
        label: "ERROR",
        icon: Icons.alert,
        badge: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
        toastBg: "bg-[#180F17] border-rose-500/30 text-rose-200",
        indicator: "bg-rose-500",
      };
    case "WARN":
    case "WARNING":
      return {
        id: "WARN",
        label: "WARN",
        icon: Icons.alert,
        badge: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
        toastBg: "bg-[#18140E] border-amber-500/30 text-amber-200",
        indicator: "bg-amber-500",
      };
    case "DEBUG":
      return {
        id: "DEBUG",
        label: "DEBUG",
        icon: Icons.search,
        badge: "bg-slate-800 text-slate-400 border border-slate-700/60",
        toastBg: "bg-[#0E121E] border-slate-700/60 text-slate-300",
        indicator: "bg-slate-500",
      };
    case "INFO":
    default:
      return {
        id: "INFO",
        label: "INFO",
        icon: Icons.info,
        badge: "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30",
        toastBg: "bg-[#0C1523] border-cyan-500/30 text-cyan-200",
        indicator: "bg-cyan-500",
      };
  }
};
