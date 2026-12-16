import type { NotificationItem } from "@/types/app";

export function formatPrettyMessage(rawMessage?: string): string {
  const raw = rawMessage || "";
  try {
    const jsonStart = raw.indexOf("{");
    if (jsonStart !== -1) {
      const parsed = JSON.parse(raw.substring(jsonStart));
      return `${raw.substring(0, jsonStart)}\n${JSON.stringify(parsed, null, 2)}`;
    }
  } catch {
    // plain text log
  }
  return raw;
}

export function copyWithReset(text: string, setCopied: (v: boolean) => void): void {
  void navigator.clipboard.writeText(text);
  setCopied(true);
  setTimeout(() => setCopied(false), 2000);
}

export function copyNotificationLog(log: NotificationItem, setCopied: (v: boolean) => void): void {
  const label = log.type ? `${log.type} (${log.severity || "info"})` : `${log.level} [${log.caller}]`;
  const text = `[${log.timestamp}] [${label}]\n${log.title ? `${log.title}\n` : ""}${log.message || ""}`;
  copyWithReset(text, setCopied);
}
