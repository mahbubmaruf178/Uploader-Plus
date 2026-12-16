import type { telegramAuthSignal } from "../../../signals";

type TelegramUser = typeof telegramAuthSignal.value.user;

export function formatTelegramUser(u: TelegramUser): string {
  if (!u) return "Authenticated session";
  const name = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
  const handle = u.username ? `@${u.username}` : "";
  return [name, handle].filter(Boolean).join(" ") || u.phone || `ID ${u.id}`;
}

export function formatFileLimitLabel(u: TelegramUser): string {
  if (!u) return "2 GB / 4 GB limit";
  return u.is_premium ? "Telegram Premium · 4 GB/file" : "Standard · 2 GB/file";
}
