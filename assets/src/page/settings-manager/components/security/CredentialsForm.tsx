import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { authRequiredSignal } from "@/lib/auth";
import type { PasswordStrength } from "./passwordStrength";
import { PasswordInput } from "./PasswordInput";
import type { SecurityController } from "./useSecuritySettings";

function CurrentPasswordSection(props: { ctrl: SecurityController }): JSX.Element {
  return (
    <Show when={authRequiredSignal.value}>
      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2.5">
        <div class="flex items-center justify-between">
          <label class="font-bold text-slate-200 block">
            Current Password <span class="text-rose-400">*</span>
          </label>
          <span class="text-[10px] text-slate-500 font-medium">Required to authorize changes</span>
        </div>
        <PasswordInput
          value={props.ctrl.currentPassword()}
          visible={props.ctrl.showCurrent()}
          onInput={props.ctrl.setCurrentPassword}
          onToggleVisible={() => props.ctrl.setShowCurrent((v) => !v)}
          autocomplete="current-password"
          placeholder="Enter your current password"
          disabled={props.ctrl.submitting()}
        />
      </div>
    </Show>
  );
}

function UsernameInput(props: { ctrl: SecurityController }): JSX.Element {
  return (
    <input
      type="text"
      value={props.ctrl.newUsername()}
      onInput={(e) => props.ctrl.setNewUsername(e.currentTarget.value)}
      autocomplete="username"
      maxLength={64}
      placeholder={props.ctrl.currentUsername()}
      disabled={props.ctrl.submitting()}
      class={`w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border text-white font-mono text-xs outline-none transition-colors ${
        props.ctrl.usernameHasWhitespace()
          ? "border-rose-500/60 focus:border-rose-500"
          : "border-slate-800 focus:border-indigo-500"
      }`}
    />
  );
}

function UsernameSection(props: { ctrl: SecurityController }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2.5">
      <div class="flex items-center justify-between">
        <label class="font-bold text-slate-200 block">Username</label>
        <Show when={props.ctrl.usernameChanged()}>
          <span class="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
            Will update to &quot;{props.ctrl.trimmedUsername()}&quot;
          </span>
        </Show>
      </div>
      <p class="text-[11px] text-slate-400 leading-relaxed">
        Keep as <span class="font-mono text-slate-200">{props.ctrl.currentUsername()}</span> or
        enter a new username (1–64 characters, no spaces).
      </p>
      <UsernameInput ctrl={props.ctrl} />
      <Show when={props.ctrl.usernameHasWhitespace()}>
        <p class="text-[11px] text-rose-400 font-medium">Username cannot contain spaces or whitespace.</p>
      </Show>
    </div>
  );
}

function PasswordStrengthMeter(props: { strength: PasswordStrength | null }): JSX.Element {
  return (
    <Show when={props.strength}>
      {(s) => (
        <div class="space-y-1 pt-1">
          <div class="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
            <div class={`h-full rounded-full transition-all duration-300 ${s().barClass}`} style={{ width: `${s().percent}%` }} />
          </div>
          <div class="flex items-center justify-between text-[10px]">
            <span class="text-slate-500">Password strength</span>
            <span class={`font-bold ${s().textClass}`}>{s().label}</span>
          </div>
        </div>
      )}
    </Show>
  );
}

function NewPasswordField(props: { ctrl: SecurityController }): JSX.Element {
  const border = () =>
    props.ctrl.passwordTooShort()
      ? "border-rose-500/60 focus:border-rose-500"
      : "border-slate-800 focus:border-indigo-500";
  return (
    <div class="space-y-1.5">
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">New Password</label>
      <PasswordInput
        value={props.ctrl.newPassword()}
        visible={props.ctrl.showNew()}
        onInput={props.ctrl.setNewPassword}
        onToggleVisible={() => props.ctrl.setShowNew((v) => !v)}
        autocomplete="new-password"
        maxLength={128}
        placeholder="Leave blank to keep current"
        disabled={props.ctrl.submitting()}
        borderClass={border()}
      />
      <PasswordStrengthMeter strength={props.ctrl.strength()} />
      <Show when={props.ctrl.passwordTooShort()}>
        <p class="text-[11px] text-rose-400 font-medium">Must be at least 4 characters.</p>
      </Show>
    </div>
  );
}

function confirmBorderClass(ctrl: SecurityController): string {
  if (ctrl.passwordMismatch()) return "border-rose-500/60 focus:border-rose-500";
  if (ctrl.passwordProvided() && ctrl.trimmedConfirm() === ctrl.trimmedNewPassword()) {
    return "border-emerald-500/50 focus:border-emerald-500";
  }
  return "border-slate-800 focus:border-indigo-500";
}

function ConfirmPasswordField(props: { ctrl: SecurityController }): JSX.Element {
  const matched = () =>
    props.ctrl.passwordProvided() && props.ctrl.trimmedConfirm() !== "" && !props.ctrl.passwordMismatch();
  return (
    <div class="space-y-1.5">
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Confirm New Password</label>
      <PasswordInput
        value={props.ctrl.confirmPassword()}
        visible={props.ctrl.showConfirm()}
        onInput={props.ctrl.setConfirmPassword}
        onToggleVisible={() => props.ctrl.setShowConfirm((v) => !v)}
        autocomplete="new-password"
        maxLength={128}
        placeholder="Re-enter new password"
        disabled={props.ctrl.submitting() || !props.ctrl.passwordProvided()}
        borderClass={confirmBorderClass(props.ctrl)}
      />
      <Show when={props.ctrl.passwordMismatch()}>
        <p class="text-[11px] text-rose-400 font-medium">Passwords do not match.</p>
      </Show>
      <Show when={matched()}>
        <p class="text-[11px] text-emerald-400 font-medium inline-flex items-center gap-1">
          {Icons.check("w-3 h-3")}
          <span>Passwords match</span>
        </p>
      </Show>
    </div>
  );
}

function SpinnerIcon(): JSX.Element {
  return (
    <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
      <path
        class="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

function RevokeSessionsCheckbox(props: { ctrl: SecurityController }): JSX.Element {
  return (
    <label class="inline-flex items-center gap-2.5 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={props.ctrl.revokeOthers()}
        onChange={(e) => props.ctrl.setRevokeOthers(e.currentTarget.checked)}
        class="w-4 h-4 rounded bg-slate-950 border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
      />
      <div>
        <span class="text-xs font-bold text-slate-200 block">Sign out other active sessions</span>
        <span class="text-[10px] text-slate-400">
          Rotates your session token and invalidates all other logged-in browsers
        </span>
      </div>
    </label>
  );
}

function SubmitCredentialsButton(props: { ctrl: SecurityController }): JSX.Element {
  return (
    <button
      type="submit"
      disabled={!props.ctrl.canSubmit()}
      class={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 shrink-0 ${
        props.ctrl.canSubmit()
          ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/25 cursor-pointer"
          : "bg-slate-800 text-slate-500 border border-slate-800 cursor-not-allowed"
      }`}
    >
      <Show
        when={props.ctrl.submitting()}
        fallback={<>{Icons.key("w-3.5 h-3.5")}<span>Update Credentials</span></>}
      >
        <SpinnerIcon />
        <span>Updating Credentials...</span>
      </Show>
    </button>
  );
}

function SubmitFooter(props: { ctrl: SecurityController }): JSX.Element {
  return (
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
      <RevokeSessionsCheckbox ctrl={props.ctrl} />
      <SubmitCredentialsButton ctrl={props.ctrl} />
    </div>
  );
}

export function CredentialsForm(props: { ctrl: SecurityController }): JSX.Element {
  return (
    <form onSubmit={(e) => void props.ctrl.handleSubmit(e)} class="space-y-5 text-xs">
      <CurrentPasswordSection ctrl={props.ctrl} />
      <UsernameSection ctrl={props.ctrl} />
      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-4">
        <div>
          <span class="font-bold text-slate-200 block">New Password</span>
          <p class="text-[11px] text-slate-400 mt-0.5">
            Leave blank if you only want to change your username. Minimum 4 characters.
          </p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <NewPasswordField ctrl={props.ctrl} />
          <ConfirmPasswordField ctrl={props.ctrl} />
        </div>
      </div>
      <SubmitFooter ctrl={props.ctrl} />
    </form>
  );
}
