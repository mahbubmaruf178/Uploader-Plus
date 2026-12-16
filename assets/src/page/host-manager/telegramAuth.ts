/**
 * Telegram MTProto interactive authentication and chat-picker actions.
 */

import { batch } from "@/lib/signal";
import {
  INITIAL_TELEGRAM_AUTH,
  type TelegramChatItem,
  type TelegramUserInfo,
} from "./helpers";
import {
  formDataSignal,
  hostGroup,
  showToast,
  telegramAuthSignal,
  updateFormData,
  updateTelegramAuth,
} from "./state";

const buildTelegramAuthPayload = () => {
  const f = formDataSignal.value;
  return {
    title: f.title || "",
    client_id: f.client_id || "",
    client_secret: f.client_secret || "",
    username: f.username || "",
    root_folder_id: f.root_folder_id || "",
    cookie: f.cookie || "",
  };
};

const applyTelegramAuthorizedUser = (user: TelegramUserInfo | null): void => {
  batch(() => {
    updateTelegramAuth({
      stage: "authorized",
      authId: "",
      code: "",
      password: "",
      user,
      error: "",
    });
    if (!formDataSignal.value.title?.trim() && user) {
      const label = user.username ? `@${user.username}` : user.first_name || "Telegram";
      updateFormData({ title: `Telegram (${label})` });
    }
  });
};

export const resetTelegramAuthFlow = (): void => {
  const activeAuthId = telegramAuthSignal.value.authId;
  if (activeAuthId) {
    void hostGroup.get("telegram-cancel-auth", { auth_id: activeAuthId }).catch(() => {});
  }
  telegramAuthSignal.value = { ...INITIAL_TELEGRAM_AUTH };
};

export const checkTelegramAuthStatus = async (probe = true): Promise<void> => {
  const f = formDataSignal.value;
  if (!f.client_id || !f.client_secret) return;
  updateTelegramAuth({ checkingStatus: true, error: "" });
  try {
    const res = await hostGroup.get("telegram-auth-status", {
      ...buildTelegramAuthPayload(),
      probe,
    });
    if (res && res.status === "ok" && res.authorized) {
      updateTelegramAuth({
        stage: "authorized",
        user: (res.user as TelegramUserInfo) || null,
        error: "",
        checkingStatus: false,
      });
    } else {
      updateTelegramAuth({ stage: "idle", user: null, checkingStatus: false });
    }
  } catch {
    updateTelegramAuth({ checkingStatus: false });
  }
};

export const handleTelegramLoadChats = async (): Promise<void> => {
  updateTelegramAuth({ loadingChats: true, error: "" });
  try {
    const res = await hostGroup.get("telegram-list-chats", buildTelegramAuthPayload());
    if (res && res.status === "ok" && Array.isArray(res.chats)) {
      updateTelegramAuth({
        chats: res.chats as TelegramChatItem[],
        loadingChats: false,
      });
    } else {
      updateTelegramAuth({
        loadingChats: false,
        error: res?.message || "Failed to load Telegram chats",
      });
    }
  } catch (err: any) {
    updateTelegramAuth({
      loadingChats: false,
      error: err?.message || "Failed to load Telegram chats",
    });
  }
};

export const handleTelegramSendCode = async (): Promise<void> => {
  const f = formDataSignal.value;
  if (!f.client_id?.trim() || !f.client_secret?.trim() || !f.username?.trim()) {
    updateTelegramAuth({
      stage: "error",
      error:
        "Please fill in API ID, API Hash, and Phone Number (with country code, e.g. +1...) first.",
    });
    return;
  }
  updateTelegramAuth({ stage: "sending", error: "", code: "", password: "", passwordHint: "" });
  try {
    const res = await hostGroup.get("telegram-send-code", buildTelegramAuthPayload());
    if (res && res.status === "ok") {
      if (res.already_authorized || res.auth_status === "authorized") {
        applyTelegramAuthorizedUser((res.user as TelegramUserInfo) || null);
        showToast("Telegram account is already signed in!", "success");
        void handleTelegramLoadChats();
        return;
      }
      updateTelegramAuth({
        stage: "code_sent",
        authId: res.auth_id || "",
        deliveryType: res.delivery_type || "Telegram",
        error: "",
      });
      showToast(
        `Verification code sent via ${res.delivery_type || "Telegram"}. Enter the code below.`,
        "success"
      );
    } else {
      updateTelegramAuth({
        stage: "error",
        error: res?.message || "Failed to send Telegram verification code",
      });
    }
  } catch (err: any) {
    updateTelegramAuth({
      stage: "error",
      error: err?.message || "Failed to send Telegram verification code",
    });
  }
};

export const handleTelegramVerifyCode = async (): Promise<void> => {
  const state = telegramAuthSignal.value;
  if (!state.authId || !state.code.trim()) {
    updateTelegramAuth({ error: "Enter the verification code sent to your Telegram account." });
    return;
  }
  updateTelegramAuth({ stage: "verifying", error: "" });
  try {
    const res = await hostGroup.get("telegram-verify-code", {
      auth_id: state.authId,
      code: state.code.trim(),
    });
    if (res && res.status === "ok") {
      if (res.auth_status === "2fa_required") {
        updateTelegramAuth({
          stage: "2fa_required",
          authId: res.auth_id || state.authId,
          passwordHint: res.password_hint || "",
          password: "",
          error: "",
        });
        return;
      }
      applyTelegramAuthorizedUser((res.user as TelegramUserInfo) || null);
      showToast("Signed in to Telegram successfully!", "success");
      void handleTelegramLoadChats();
    } else {
      updateTelegramAuth({
        stage: "code_sent",
        error: res?.message || "Verification code failed",
      });
    }
  } catch (err: any) {
    updateTelegramAuth({
      stage: "code_sent",
      error: err?.message || "Verification code failed",
    });
  }
};

export const handleTelegramVerify2FA = async (): Promise<void> => {
  const state = telegramAuthSignal.value;
  if (!state.authId || !state.password) {
    updateTelegramAuth({ error: "Enter your Telegram Two-Step Verification cloud password." });
    return;
  }
  updateTelegramAuth({ stage: "verifying", error: "" });
  try {
    const res = await hostGroup.get("telegram-verify-2fa", {
      auth_id: state.authId,
      password: state.password,
    });
    if (res && res.status === "ok") {
      applyTelegramAuthorizedUser((res.user as TelegramUserInfo) || null);
      showToast("Telegram 2FA verified — signed in successfully!", "success");
      void handleTelegramLoadChats();
    } else {
      updateTelegramAuth({
        stage: "2fa_required",
        error: res?.message || "2FA password verification failed",
      });
    }
  } catch (err: any) {
    updateTelegramAuth({
      stage: "2fa_required",
      error: err?.message || "2FA password verification failed",
    });
  }
};

export const handleTelegramLogout = async (): Promise<void> => {
  try {
    const res = await hostGroup.get("telegram-logout", buildTelegramAuthPayload());
    if (res && res.status === "ok") {
      telegramAuthSignal.value = { ...INITIAL_TELEGRAM_AUTH };
      showToast("Signed out of Telegram session.", "success");
    } else {
      updateTelegramAuth({ error: res?.message || "Failed to sign out" });
    }
  } catch (err: any) {
    updateTelegramAuth({ error: err?.message || "Failed to sign out" });
  }
};
