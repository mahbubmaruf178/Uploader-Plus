import { createEffect, createMemo, createSignal, onMount, untrack } from "solid-js";
import {
  authRequiredSignal,
  authSourceSignal,
  changeCredentials,
  checkAuth,
  currentUsernameSignal,
} from "@/lib/auth";
import { fetchSettings, settingsSignal, type SettingsFeedback } from "../../signals";
import { getPasswordStrength } from "./passwordStrength";

function createSecuritySignals(currentUsername: () => string) {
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

  return {
    currentPassword, setCurrentPassword,
    newUsername, setNewUsername,
    newPassword, setNewPassword,
    confirmPassword, setConfirmPassword,
    revokeOthers, setRevokeOthers,
    showCurrent, setShowCurrent,
    showNew, setShowNew,
    showConfirm, setShowConfirm,
    submitting, setSubmitting,
    feedback, setFeedback,
  };
}

type SecuritySignals = ReturnType<typeof createSecuritySignals>;

function createSecurityValidation(
  s: SecuritySignals,
  currentUsername: () => string,
  isEnvManaged: () => boolean
) {
  const trimmedUsername = () => s.newUsername().trim();
  const trimmedNewPassword = () => s.newPassword().trim();
  const trimmedConfirm = () => s.confirmPassword().trim();
  const usernameChanged = () => trimmedUsername() !== "" && trimmedUsername() !== currentUsername();
  const passwordProvided = () => trimmedNewPassword() !== "";
  const usernameHasWhitespace = () => /\s/.test(trimmedUsername());
  const passwordTooShort = () => passwordProvided() && trimmedNewPassword().length < 4;
  const passwordMismatch = () =>
    passwordProvided() && trimmedConfirm() !== "" && trimmedNewPassword() !== trimmedConfirm();
  const confirmMissing = () => passwordProvided() && trimmedConfirm() === "";
  const currentPasswordMissing = () => authRequiredSignal.value && s.currentPassword().trim() === "";
  const canSubmit = () =>
    !isEnvManaged() && !s.submitting() && (usernameChanged() || passwordProvided()) &&
    !currentPasswordMissing() && !usernameHasWhitespace() && trimmedUsername().length <= 64 &&
    !passwordTooShort() && !passwordMismatch() && !confirmMissing();

  return {
    trimmedUsername, trimmedNewPassword, trimmedConfirm, usernameChanged, passwordProvided,
    usernameHasWhitespace, passwordTooShort, passwordMismatch, canSubmit,
    strength: createMemo(() => getPasswordStrength(trimmedNewPassword())),
  };
}

type SecurityValidation = ReturnType<typeof createSecurityValidation>;

function createSubmitAction(s: SecuritySignals, v: SecurityValidation) {
  return async (e?: Event) => {
    if (e) e.preventDefault();
    if (!v.canSubmit()) return;
    s.setSubmitting(true);
    s.setFeedback(null);
    const res = await changeCredentials({
      currentPassword: s.currentPassword().trim(),
      newUsername: v.trimmedUsername(),
      newPassword: v.trimmedNewPassword(),
      confirmPassword: v.trimmedConfirm(),
      revokeOthers: s.revokeOthers(),
    });
    s.setSubmitting(false);
    if (!res.ok) {
      s.setFeedback({ type: "error", message: res.message || "Failed to update credentials." });
      return;
    }
    s.setCurrentPassword("");
    s.setNewPassword("");
    s.setConfirmPassword("");
    const msg = res.sessionRotated
      ? `${res.message}. All other active sessions have been signed out.`
      : res.message;
    s.setFeedback({ type: "success", message: msg });
    void fetchSettings();
  };
}

export function useSecuritySettings() {
  const isEnvManaged = () => authSourceSignal.value === "env";
  const currentUsername = createMemo(
    () => currentUsernameSignal.value || settingsSignal.value?.AuthUsername || "admin"
  );
  const s = createSecuritySignals(currentUsername);
  const v = createSecurityValidation(s, currentUsername, isEnvManaged);

  onMount(() => void checkAuth());
  createEffect(() => {
    const uname = currentUsername();
    if (uname && !untrack(s.submitting)) s.setNewUsername(uname);
  });

  return {
    isEnvManaged,
    currentUsername,
    ...s,
    ...v,
    handleSubmit: createSubmitAction(s, v),
  };
}

export type SecurityController = ReturnType<typeof useSecuritySettings>;
