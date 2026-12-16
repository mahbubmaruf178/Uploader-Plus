import { authSourceSignal } from "@/lib/auth";

export interface PasswordStrength {
  label: string;
  percent: number;
  barClass: string;
  textClass: string;
}

function scorePassword(password: string): number {
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return score;
}

export function getPasswordStrength(password: string): PasswordStrength | null {
  if (!password) return null;
  const score = scorePassword(password);
  if (password.length < 4 || score <= 1) {
    return { label: "Weak", percent: 25, barClass: "bg-rose-500", textClass: "text-rose-400" };
  }
  if (score === 2) {
    return { label: "Fair", percent: 50, barClass: "bg-amber-500", textClass: "text-amber-400" };
  }
  if (score <= 4) {
    return { label: "Good", percent: 75, barClass: "bg-cyan-500", textClass: "text-cyan-400" };
  }
  return { label: "Strong", percent: 100, barClass: "bg-emerald-500", textClass: "text-emerald-400" };
}

export function getStorageBadgeLabel(): string {
  const src = authSourceSignal.value;
  if (src === "env") return "Environment Variables";
  if (src === "sqlite") return "SQLite (bcrypt hash)";
  return "bcrypt hash";
}
