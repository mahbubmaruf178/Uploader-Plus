import type { IconFn } from "@/components/Icons";

export interface NotificationTab {
  id: string;
  label: string;
  icon: IconFn;
}

export interface LogLevelOption {
  id: string;
  label: string;
  color: string;
  badge: string;
}

export interface FriendlyTag {
  label: string;
  class: string;
}

export interface FriendlyAction {
  label: string;
  url?: string;
  href?: string;
}

export interface FriendlyNotification {
  category: string;
  badgeLabel: string;
  badgeClass: string;
  icon: IconFn;
  iconBg: string;
  title: string;
  description: string;
  filename: string;
  size: string;
  host: string;
  savedPath: string;
  tags: FriendlyTag[];
  relativeTime: string;
  action: FriendlyAction | null;
  url: string;
}

export interface NotificationMeta {
  category: string;
  label: string;
  icon: IconFn;
  badge: string;
  indicator?: string;
}

export interface LevelMeta {
  id: string;
  label: string;
  icon: IconFn;
  badge: string;
  toastBg: string;
  indicator: string;
}

export interface StructuredEventStyle {
  badgeLabel: string;
  badgeClass: string;
  icon: IconFn;
  iconBg: string;
}

export interface RawLogContext {
  rawMsg: string;
  cleanNoUploader: string;
  level: string;
  relTime: string;
}
