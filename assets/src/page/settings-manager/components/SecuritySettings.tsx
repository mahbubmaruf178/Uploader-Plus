import { Show, createEffect, createMemo, createSignal, onMount, untrack, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  authRequiredSignal,
  currentUsernameSignal,
  authSourceSignal,
  changeCredentials,
  checkAuth,
  logout,
} from "@/lib/auth";
import { settingsSignal, fetchSettings, type SettingsFeedback } from "../signals";

interface PasswordStrength {
  label: string;
  percent: number;
  barClass: string;
  textClass: string;
}

function getPasswordStrength(password: string): PasswordStrength | null {
  if (!password) return null;
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (password.length < 4 || score <= 1) {
    return { label: "Weak", percent: 25, barClass: "bg-rose-500", textClass: "text-rose-400" };
  }
  if (score === 2) {
    return { label: "Fair", percent: 50, barClass: "bg-amber-500", textClass: "text-amber-400" };
  }
  if (score === 3 || score === 4) {
    return { label: "Good", percent: 75, barClass: "bg-cyan-500", textClass: "text-cyan-400" };
  }
  return {
    label: "Strong",
    percent: 100,
    barClass: "bg-emerald-500",
    textClass: "text-emerald-400",
  };
}

export default function SecuritySettings(): JSX.Element {
  const isEnvManaged = () => authSourceSignal.value === "env";
  const currentUsername = createMemo(
    () => currentUsernameSignal.value || settingsSignal.value?.AuthUsername || "admin"
  );

  const [currentPassword, setCurrentPassword] = createSignal("");
  const [newUsername, setNewUsername] = createSignal(currentUsername());
  const [newPassword, setNewPassword] = createSignal("");
  const [confirmPassword, setConfirmPassword] = createSignal("");
  const [revokeOthers, setRevokeOthers] = createSignal(true);

  const [showCurrent, setShowCurrent] = createSignal(false);
  const [showNew, setShowNew] = createSignal(false);
  const [showConfirm, setShowConfirm] = createSignal(false);

  const [submitting, setSubmitting] = createSignal(false);
  const [feedback, setFeedback] = createSignal<SettingsFeedback | null>(null);

  onMount(() => {
    void checkAuth();
  });

  createEffect(() => {
    const uname = currentUsername();
    if (uname && !untrack(submitting)) {
      setNewUsername(uname);
    }
  });

  const trimmedUsername = () => newUsername().trim();
  const trimmedNewPassword = () => newPassword().trim();
  const trimmedConfirm = () => confirmPassword().trim();

  const usernameChanged = () =>
    trimmedUsername() !== "" && trimmedUsername() !== currentUsername();
  const passwordProvided = () => trimmedNewPassword() !== "";
  const hasChanges = () => usernameChanged() || passwordProvided();

  const usernameHasWhitespace = () => /\s/.test(trimmedUsername());
  const passwordTooShort = () => passwordProvided() && trimmedNewPassword().length < 4;
  const passwordMismatch = () =>
    passwordProvided() && trimmedConfirm() !== "" && trimmedNewPassword() !== trimmedConfirm();
  const confirmMissing = () => passwordProvided() && trimmedConfirm() === "";
  const currentPasswordMissing = () =>
    authRequiredSignal.value && currentPassword().trim() === "";

  const canSubmit = () =>
    !isEnvManaged() &&
    !submitting() &&
    hasChanges() &&
    !currentPasswordMissing() &&
    !usernameHasWhitespace() &&
    trimmedUsername().length <= 64 &&
    !passwordTooShort() &&
    !passwordMismatch() &&
    !confirmMissing();

  const storageBadgeLabel = () => {
    const src = authSourceSignal.value;
    if (src === "env") return "Environment Variables";
    if (src === "sqlite") return "SQLite (bcrypt hash)";
    return "bcrypt hash";
  };

  const strength = createMemo(() => getPasswordStrength(trimmedNewPassword()));

  const handleSubmit = async (e?: Event) => {
    if (e) e.preventDefault();
    if (!canSubmit()) return;

    setSubmitting(true);
    setFeedback(null);

    const res = await changeCredentials({
      currentPassword: currentPassword().trim(),
      newUsername: trimmedUsername(),
      newPassword: trimmedNewPassword(),
      confirmPassword: trimmedConfirm(),
      revokeOthers: revokeOthers(),
    });

    setSubmitting(false);

    if (res.ok) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "success",
        message: res.sessionRotated
          ? `${res.message}. All other active sessions have been signed out.`
          : res.message,
      });
      void fetchSettings();
    } else {
      setFeedback({
        type: "error",
        message: res.message || "Failed to update credentials.",
      });
    }
  };

  return (
    <div class="space-y-6">
      {/* Main Security & Credentials Card */}
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
        {/* Section Header */}
        <div class="flex items-start justify-between pb-4 border-b border-slate-800 gap-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
              {Icons.lock("w-5 h-5")}
            </div>
            <div>
              <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                Security &amp; Account Credentials
              </h2>
              <p class="text-xs text-slate-400 mt-0.5">
                Credentials are hashed one-way with{" "}
                <span class="font-mono text-indigo-300">bcrypt</span> inside your local gitignored
                SQLite database (<span class="font-mono text-slate-300">data/</span>) — never stored
                in Git.
              </p>
            </div>
          </div>

          <span
            class={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider shrink-0 inline-flex items-center gap-1.5 ${
              authRequiredSignal.value
                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/25"
                : "bg-amber-500/10 text-amber-400 border border-amber-500/25"
            }`}
          >
            {authRequiredSignal.value ? Icons.lock("w-3 h-3") : Icons.unlock("w-3 h-3")}
            <span>{authRequiredSignal.value ? "Protected" : "Open Access"}</span>
          </span>
        </div>

        {/* Current Account Summary Strip */}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5">
            <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
              Active Username
            </span>
            <span class="font-mono font-bold text-white text-sm">{currentUsername()}</span>
          </div>
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5">
            <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
              Password Storage
            </span>
            <span
              class={`font-mono font-semibold text-xs ${
                isEnvManaged() ? "text-amber-300" : "text-emerald-400"
              }`}
            >
              {storageBadgeLabel()}
            </span>
          </div>
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div>
              <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                Active Session
              </span>
              <Show
                when={authRequiredSignal.value}
                fallback={
                  <span class="font-semibold text-amber-400 text-xs">
                    Open Access (No Lock Enabled)
                  </span>
                }
              >
                <span class="font-semibold text-emerald-400 text-xs">Authenticated</span>
              </Show>
            </div>
            <Show when={authRequiredSignal.value}>
              <button
                type="button"
                onClick={() => void logout()}
                class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/15 border border-slate-700 hover:border-rose-500/30 text-slate-300 hover:text-rose-300 text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1.5"
                title="Lock console and sign out"
              >
                {Icons.lock("w-3 h-3")}
                <span>Lock</span>
              </button>
            </Show>
          </div>
        </div>

        {/* Environment Override Notice */}
        <Show when={isEnvManaged()}>
          <div class="p-3.5 rounded-2xl border bg-amber-500/10 border-amber-500/25 text-amber-200 text-xs flex items-start gap-2.5">
            <span class="shrink-0 mt-0.5">{Icons.alert("w-4 h-4 text-amber-400")}</span>
            <div class="space-y-1">
              <span class="font-bold block">Managed by Environment Variables</span>
              <p class="text-[11px] text-amber-200/80 leading-relaxed">
                <code class="px-1 py-0.5 rounded bg-black/30 font-mono">UP_AUTH_USERNAME</code> /{" "}
                <code class="px-1 py-0.5 rounded bg-black/30 font-mono">UP_AUTH_PASSWORD</code> are
                set in the server environment and override database credentials. Unset those
                variables to manage credentials from this page.
              </p>
            </div>
          </div>
        </Show>

        {/* Feedback Banner */}
        <Show when={feedback()}>
          {(fb) => (
            <div
              class={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold animate-fadeIn ${
                fb().type === "success"
                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                  : "bg-rose-500/10 border-rose-500/25 text-rose-300"
              }`}
            >
              <div class="flex items-center gap-2">
                <span class="shrink-0">
                  {fb().type === "success"
                    ? Icons.checkCircle("w-4 h-4 text-emerald-400")
                    : Icons.alert("w-4 h-4 text-rose-400")}
                </span>
                <span>{fb().message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                class="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                {Icons.close("w-3.5 h-3.5")}
              </button>
            </div>
          )}
        </Show>

        {/* Change Username & Password Form */}
        <form onSubmit={(e) => void handleSubmit(e)} class="space-y-5 text-xs">
          {/* 1. Current Password Verification */}
          <Show when={authRequiredSignal.value}>
            <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2.5">
              <div class="flex items-center justify-between">
                <label class="font-bold text-slate-200 block">
                  Current Password <span class="text-rose-400">*</span>
                </label>
                <span class="text-[10px] text-slate-500 font-medium">
                  Required to authorize changes
                </span>
              </div>
              <div class="relative flex items-center">
                <input
                  type={showCurrent() ? "text" : "password"}
                  value={currentPassword()}
                  onInput={(e) => setCurrentPassword(e.currentTarget.value)}
                  autocomplete="current-password"
                  placeholder="Enter your current password"
                  disabled={submitting()}
                  class="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono text-xs focus:border-indigo-500 outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  class="absolute right-2.5 p-1 rounded-lg text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                  tabindex={-1}
                  title={showCurrent() ? "Hide password" : "Show password"}
                >
                  {showCurrent() ? Icons.eyeOff("w-4 h-4") : Icons.eye("w-4 h-4")}
                </button>
              </div>
            </div>
          </Show>

          {/* 2. New Username */}
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2.5">
            <div class="flex items-center justify-between">
              <label class="font-bold text-slate-200 block">Username</label>
              <Show when={usernameChanged()}>
                <span class="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
                  Will update to &quot;{trimmedUsername()}&quot;
                </span>
              </Show>
            </div>
            <p class="text-[11px] text-slate-400 leading-relaxed">
              Keep as <span class="font-mono text-slate-200">{currentUsername()}</span> or enter a
              new username (1–64 characters, no spaces).
            </p>
            <input
              type="text"
              value={newUsername()}
              onInput={(e) => setNewUsername(e.currentTarget.value)}
              autocomplete="username"
              maxLength={64}
              placeholder={currentUsername()}
              disabled={submitting()}
              class={`w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border text-white font-mono text-xs outline-none transition-colors ${
                usernameHasWhitespace()
                  ? "border-rose-500/60 focus:border-rose-500"
                  : "border-slate-800 focus:border-indigo-500"
              }`}
            />
            <Show when={usernameHasWhitespace()}>
              <p class="text-[11px] text-rose-400 font-medium">
                Username cannot contain spaces or whitespace.
              </p>
            </Show>
          </div>

          {/* 3. New Password & Confirmation */}
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-4">
            <div>
              <span class="font-bold text-slate-200 block">New Password</span>
              <p class="text-[11px] text-slate-400 mt-0.5">
                Leave blank if you only want to change your username. Minimum 4 characters.
              </p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* New Password Input */}
              <div class="space-y-1.5">
                <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  New Password
                </label>
                <div class="relative flex items-center">
                  <input
                    type={showNew() ? "text" : "password"}
                    value={newPassword()}
                    onInput={(e) => setNewPassword(e.currentTarget.value)}
                    autocomplete="new-password"
                    maxLength={128}
                    placeholder="Leave blank to keep current"
                    disabled={submitting()}
                    class={`w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border text-white font-mono text-xs outline-none transition-colors ${
                      passwordTooShort()
                        ? "border-rose-500/60 focus:border-rose-500"
                        : "border-slate-800 focus:border-indigo-500"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    class="absolute right-2.5 p-1 rounded-lg text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                    tabindex={-1}
                    title={showNew() ? "Hide password" : "Show password"}
                  >
                    {showNew() ? Icons.eyeOff("w-4 h-4") : Icons.eye("w-4 h-4")}
                  </button>
                </div>

                {/* Strength Indicator */}
                <Show when={strength()}>
                  {(s) => (
                    <div class="space-y-1 pt-1">
                      <div class="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                        <div
                          class={`h-full rounded-full transition-all duration-300 ${s().barClass}`}
                          style={{ width: `${s().percent}%` }}
                        />
                      </div>
                      <div class="flex items-center justify-between text-[10px]">
                        <span class="text-slate-500">Password strength</span>
                        <span class={`font-bold ${s().textClass}`}>{s().label}</span>
                      </div>
                    </div>
                  )}
                </Show>
                <Show when={passwordTooShort()}>
                  <p class="text-[11px] text-rose-400 font-medium">Must be at least 4 characters.</p>
                </Show>
              </div>

              {/* Confirm Password Input */}
              <div class="space-y-1.5">
                <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Confirm New Password
                </label>
                <div class="relative flex items-center">
                  <input
                    type={showConfirm() ? "text" : "password"}
                    value={confirmPassword()}
                    onInput={(e) => setConfirmPassword(e.currentTarget.value)}
                    autocomplete="new-password"
                    maxLength={128}
                    placeholder="Re-enter new password"
                    disabled={submitting() || !passwordProvided()}
                    class={`w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border text-white font-mono text-xs outline-none transition-colors disabled:opacity-40 ${
                      passwordMismatch()
                        ? "border-rose-500/60 focus:border-rose-500"
                        : passwordProvided() && trimmedConfirm() === trimmedNewPassword()
                        ? "border-emerald-500/50 focus:border-emerald-500"
                        : "border-slate-800 focus:border-indigo-500"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    disabled={!passwordProvided()}
                    class="absolute right-2.5 p-1 rounded-lg text-slate-500 hover:text-slate-300 transition-colors cursor-pointer disabled:opacity-30"
                    tabindex={-1}
                    title={showConfirm() ? "Hide password" : "Show password"}
                  >
                    {showConfirm() ? Icons.eyeOff("w-4 h-4") : Icons.eye("w-4 h-4")}
                  </button>
                </div>

                <Show when={passwordMismatch()}>
                  <p class="text-[11px] text-rose-400 font-medium">Passwords do not match.</p>
                </Show>
                <Show when={passwordProvided() && trimmedConfirm() !== "" && !passwordMismatch()}>
                  <p class="text-[11px] text-emerald-400 font-medium inline-flex items-center gap-1">
                    {Icons.check("w-3 h-3")}
                    <span>Passwords match</span>
                  </p>
                </Show>
              </div>
            </div>
          </div>

          {/* 4. Session Revocation Option + Submit Action */}
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
            <label class="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={revokeOthers()}
                onChange={(e) => setRevokeOthers(e.currentTarget.checked)}
                class="w-4 h-4 rounded bg-slate-950 border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <div>
                <span class="text-xs font-bold text-slate-200 block">
                  Sign out other active sessions
                </span>
                <span class="text-[10px] text-slate-400">
                  Rotates your session token and invalidates all other logged-in browsers
                </span>
              </div>
            </label>

            <button
              type="submit"
              disabled={!canSubmit()}
              class={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 shrink-0 ${
                canSubmit()
                  ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/25 cursor-pointer"
                  : "bg-slate-800 text-slate-500 border border-slate-800 cursor-not-allowed"
              }`}
            >
              <Show
                when={submitting()}
                fallback={
                  <>
                    {Icons.key("w-3.5 h-3.5")}
                    <span>Update Credentials</span>
                  </>
                }
              >
                <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                  <circle
                    class="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    stroke-width="4"
                  />
                  <path
                    class="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                <span>Updating Credentials...</span>
              </Show>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
