/**
 * State signals and credential management for Remote Cloud Host accounts.
 */

import type { JSX } from "solid-js";
import { signal, batch } from "@/lib/signal";
import { showAlert } from "@/lib/dialog";
import {
  providersSignal,
  s3ProvidersSignal,
  providersLoadedSignal,
  fetchProviders,
  getS3ProviderSpec,
} from "@/lib/providers";
import ws from "@/lib/ws";
import type { HostAccount, HostServiceConfig } from "@/types/app";
import {
  getHostMeta,
  EMPTY_FORM,
  INITIAL_TELEGRAM_AUTH,
  buildDirectOAuthUrl,
  getProviderOAuthHref,
  type HostFormState,
  type OAuthFlowState,
  type TelegramAuthFlowState,
  type TelegramChatItem,
  type TelegramUserInfo,
} from "./helpers";

export type HostCategoryFilter = "all" | "configured" | "cloud" | "s3" | "video" | "network";

export interface HostServiceItem {
  cardKey: string;
  key: string;
  s3ProviderId?: string;
  name: string;
  category: Exclude<HostCategoryFilter, "all" | "configured">;
  badgeLabel?: string;
  icon: (cls?: string) => JSX.Element;
  badge: string;
  upload_url?: string;
  upload: HostAccount[];
}

export interface HostAccountQuota {
  provider: string;
  title: string;
  supported: boolean;
  used_bytes: number;
  total_bytes: number;
  free_bytes: number;
  used_percent: number;
  error?: string;
}

export interface HostToast {
  message: string;
  type: string;
}

export interface DeleteHostItem {
  hostname: string;
  title: string;
}

export interface ParsedImportHostEntry {
  key: string;
  upload_url: string;
  accounts: HostAccount[];
}

export interface ParsedImportConfig {
  error: string | null;
  hosts: Record<string, ParsedImportHostEntry>;
  totalAccounts: number;
  unknownHosts?: string[];
  raw?: Record<string, any>;
}

const hostGroup = ws.group("host");

// --- State Signals ---
export const hostsSignal = signal<Record<string, HostServiceConfig> | null>(null);
export const quotasSignal = signal<Record<string, HostAccountQuota>>({});
export const quotasLoadingSignal = signal<boolean>(false);
export const loadingSignal = signal<boolean>(true);
export const searchQuerySignal = signal<string>("");
export const categoryFilterSignal = signal<HostCategoryFilter>("all");
export const toastSignal = signal<HostToast | null>(null);

export const visibleKeysSignal = signal<Record<string, boolean>>({});
export const modalOpenSignal = signal<boolean>(false);
export const editingItemSignal = signal<HostAccount | null>(null);
export const formDataSignal = signal<HostFormState>({ ...EMPTY_FORM });

export const updateFormData = (patch: Partial<HostFormState>): void => {
  formDataSignal.value = { ...formDataSignal.value, ...patch };
};

export const closeModal = (): void => {
  resetTelegramAuthFlow();
  resetOAuthFlow();
  modalOpenSignal.value = false;
  editingItemSignal.value = null;
  formDataSignal.value = { ...EMPTY_FORM };
};

export const deleteModalOpenSignal = signal<boolean>(false);
export const itemToDeleteSignal = signal<DeleteHostItem | null>(null);
export const isDeletingSignal = signal<boolean>(false);
export const isSavingSignal = signal<boolean>(false);
export const testingItemsSignal = signal<Record<string, boolean>>({});

const getDefaultOAuthLocalUrl = (provider: string): string =>
  provider === "onedrive" || provider === "dropbox" || provider === "pcloud"
    ? "http://localhost:53682/"
    : "http://127.0.0.1:53682/";

export const oauthFlowSignal = signal<OAuthFlowState>({
  provider: "google_drive",
  status: "idle",
  authUrl: "",
  localUrl: "http://127.0.0.1:53682/",
  state: "",
  userEmail: "",
  driveId: "",
  targetTitle: "",
  error: "",
  manualCode: "",
  showManual: false,
});

export const updateOAuthFlow = (patch: Partial<OAuthFlowState>): void => {
  oauthFlowSignal.value = { ...oauthFlowSignal.value, ...patch };
};

export const resetOAuthFlow = (provider = "google_drive"): void => {
  if (oauthFlowSignal.value.status === "pending") {
    void stopProviderOAuth(oauthFlowSignal.value.provider);
  }
  oauthFlowSignal.value = {
    provider,
    status: "idle",
    authUrl: "",
    localUrl: getDefaultOAuthLocalUrl(provider),
    state: "",
    userEmail: "",
    driveId: "",
    targetTitle: "",
    error: "",
    manualCode: "",
    showManual: false,
  };
};

export const telegramAuthSignal = signal<TelegramAuthFlowState>({ ...INITIAL_TELEGRAM_AUTH });

export const updateTelegramAuth = (patch: Partial<TelegramAuthFlowState>): void => {
  telegramAuthSignal.value = { ...telegramAuthSignal.value, ...patch };
};

export const resetTelegramAuthFlow = (): void => {
  const activeAuthId = telegramAuthSignal.value.authId;
  if (activeAuthId) {
    void hostGroup.get("telegram-cancel-auth", { auth_id: activeAuthId }).catch(() => {});
  }
  telegramAuthSignal.value = { ...INITIAL_TELEGRAM_AUTH };
};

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
      updateTelegramAuth({
        stage: "idle",
        user: null,
        checkingStatus: false,
      });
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
      error: "Please fill in API ID, API Hash, and Phone Number (with country code, e.g. +1...) first.",
    });
    return;
  }
  updateTelegramAuth({ stage: "sending", error: "", code: "", password: "", passwordHint: "" });
  try {
    const res = await hostGroup.get("telegram-send-code", buildTelegramAuthPayload());
    if (res && res.status === "ok") {
      if (res.already_authorized || res.auth_status === "authorized") {
        const user = (res.user as TelegramUserInfo) || null;
        batch(() => {
          updateTelegramAuth({
            stage: "authorized",
            authId: "",
            user,
            error: "",
          });
          if (!formDataSignal.value.title?.trim() && user) {
            const label = user.username ? `@${user.username}` : user.first_name || "Telegram";
            updateFormData({ title: `Telegram (${label})` });
          }
        });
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
      const user = (res.user as TelegramUserInfo) || null;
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
      const user = (res.user as TelegramUserInfo) || null;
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

const mapDriverCategory = (
  key: string,
  driverCategory?: string
): Exclude<HostCategoryFilter, "all" | "configured"> => {
  if (key === "s3" || key === "cloudflare_r2" || key === "storj") return "s3";
  if (key === "ftp" || key === "netstorage" || key === "cloudinary") return "network";
  if (driverCategory === "video") return "video";
  if (driverCategory === "protocol") return "network";
  return "cloud";
};

export const getServicesList = (): HostServiceItem[] => {
  const hosts = hostsSignal.value;
  if (!hosts) return [];
  const registeredProviders = providersSignal.value;
  const registeredMap = new Map(registeredProviders.map((p) => [p.id, p]));
  const registeredOrder = registeredProviders.map((p) => p.id);
  const keys = Array.from(new Set([...registeredOrder, ...Object.keys(hosts)]));

  const items: HostServiceItem[] = [];
  for (const key of keys) {
    if (!hosts[key]) continue;

    if (key === "s3") {
      const s3Meta = getHostMeta("s3");
      const allS3Accounts = hosts["s3"].upload || [];
      const accountsBySub = new Map<string, HostAccount[]>();
      for (const acc of allS3Accounts) {
        const subId = getS3ProviderSpec(acc.device_id).id;
        const bucket = accountsBySub.get(subId);
        if (bucket) {
          bucket.push(acc);
        } else {
          accountsBySub.set(subId, [acc]);
        }
      }

      for (const sp of s3ProvidersSignal.value) {
        const subAccounts = accountsBySub.get(sp.id) || [];
        // Cloudflare R2 and Storj already have dedicated top-level cards;
        // only show their S3-subcard if the user has existing S3 accounts mapped to them.
        if ((sp.id === "cloudflare" || sp.id === "storj") && subAccounts.length === 0) {
          continue;
        }
        items.push({
          cardKey: `s3:${sp.id}`,
          key: "s3",
          s3ProviderId: sp.id,
          name: sp.name,
          category: "s3",
          badgeLabel: sp.location_constraint_required ? "S3 · REGION" : "S3",
          icon: s3Meta.icon,
          badge: s3Meta.badge,
          upload_url: sp.default_endpoint || sp.endpoint_placeholder,
          upload: subAccounts,
        });
      }
      continue;
    }

    const meta = getHostMeta(key);
    const providerInfo = registeredMap.get(key);
    items.push({
      cardKey: key,
      key,
      name: meta.label,
      category: mapDriverCategory(key, providerInfo?.category),
      icon: meta.icon,
      badge: meta.badge,
      upload_url: hosts[key].upload_url,
      upload: hosts[key].upload || [],
    });
  }

  return items;
};

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export const showToast = (message: string, type = "success", title?: string): void => {
  if (toastTimer) clearTimeout(toastTimer);
  if (type === "error") {
    toastSignal.value = null;
    void showAlert({
      title: title || "Host Manager Error",
      message,
      variant: "error",
    });
    return;
  }
  toastSignal.value = { message, type };
  toastTimer = setTimeout(() => {
    toastSignal.value = null;
  }, 4000);
};

// --- Actions ---

export const fetchHosts = async (): Promise<void> => {
  loadingSignal.value = true;
  try {
    if (!providersLoadedSignal.value) {
      void fetchProviders();
    }
    const res = await hostGroup.get("read", {});
    if (res && res.status === "ok") {
      hostsSignal.value = res.host;
      void fetchHostQuotas(false);
    } else {
      showToast(res?.message || "Failed to load host configuration", "error");
    }
  } catch (err) {
    console.error("Failed to read host config:", err);
    showToast("Error connecting to server", "error");
  } finally {
    loadingSignal.value = false;
  }
};

export const fetchHostQuotas = async (force = false): Promise<void> => {
  quotasLoadingSignal.value = true;
  try {
    const res = await hostGroup.get("quota", { force });
    if (res && res.status === "ok" && Array.isArray(res.quotas)) {
      const next: Record<string, HostAccountQuota> = { ...quotasSignal.value };
      for (const q of res.quotas as HostAccountQuota[]) {
        if (q && q.provider) {
          next[`${q.provider}-${q.title}`] = q;
        }
      }
      quotasSignal.value = next;
    }
  } catch (err) {
    console.error("Failed to load cloud storage quotas:", err);
  } finally {
    quotasLoadingSignal.value = false;
  }
};

export const applyCapturedOAuthToken = (
  payload: Record<string, any> | null | undefined,
  fallbackProvider = "google_drive"
): void => {
  if (!payload) return;
  const prov =
    payload.provider || fallbackProvider || oauthFlowSignal.value.provider || "google_drive";
  const provLabel =
    prov === "onedrive"
      ? "OneDrive"
      : prov === "dropbox"
      ? "Dropbox"
      : prov === "pcloud"
      ? "pCloud"
      : "Google Drive";

  if (payload.status === "error") {
    oauthFlowSignal.value = {
      ...oauthFlowSignal.value,
      provider: prov,
      status: "error",
      error: payload.error || `${provLabel} OAuth authorization failed`,
    };
    showToast(payload.error || `${provLabel} OAuth authorization failed`, "error");
    return;
  }

  if (payload.refresh_token) {
    batch(() => {
      oauthFlowSignal.value = {
        ...oauthFlowSignal.value,
        provider: prov,
        status: "completed",
        userEmail: payload.user_email || "",
        driveId: payload.drive_id || "",
        error: "",
      };
      const prev = formDataSignal.value;
      formDataSignal.value = {
        ...prev,
        refresh_token: payload.refresh_token,
        device_id: prov === "pcloud" && payload.hostname ? payload.hostname : prev.device_id,
        share_id:
          prov === "onedrive" && payload.drive_id && !prev.share_id
            ? payload.drive_id
            : prev.share_id,
        title:
          prev.title && prev.title.trim()
            ? prev.title
            : payload.user_email
            ? `${provLabel} (${payload.user_email})`
            : provLabel,
      };
    });

    if (payload.auto_saved) {
      showToast(
        `Captured & saved fresh ${provLabel} token${
          payload.user_email ? ` for ${payload.user_email}` : ""
        }!`,
        "success"
      );
      void fetchHosts();
    } else {
      showToast(
        `Captured fresh ${provLabel} Token${
          payload.user_email ? ` (${payload.user_email})` : ""
        }!`,
        "success"
      );
    }
  }
};

export const ensureOAuthListener = async (
  provider = "google_drive",
  targetAccount: HostAccount | null = null,
  showNotice = false
): Promise<any> => {
  const clientID = targetAccount
    ? targetAccount.client_id || ""
    : formDataSignal.value.client_id || "";
  const clientSecret = targetAccount
    ? targetAccount.client_secret || ""
    : formDataSignal.value.client_secret || "";
  const targetTitle = targetAccount
    ? targetAccount.title || ""
    : editingItemSignal.value
    ? editingItemSignal.value.title || ""
    : "";
  const startRoute =
    provider === "onedrive"
      ? "onedrive-oauth-start"
      : provider === "dropbox"
      ? "dropbox-oauth-start"
      : provider === "pcloud"
      ? "pcloud-oauth-start"
      : "google_drive-oauth-start";
  const defaultLocal =
    provider === "onedrive" || provider === "dropbox" || provider === "pcloud"
      ? "http://localhost:53682/"
      : "http://127.0.0.1:53682/";
  const provLabel =
    provider === "onedrive"
      ? "Microsoft OneDrive"
      : provider === "dropbox"
      ? "Dropbox"
      : provider === "pcloud"
      ? "pCloud"
      : "Google Drive";

  try {
    const res = await hostGroup.get(startRoute, {
      client_id: clientID,
      client_secret: clientSecret,
      title: targetTitle,
    });
    if (res && res.status === "ok") {
      const openUrl = res.local_url || defaultLocal;
      oauthFlowSignal.value = {
        ...oauthFlowSignal.value,
        provider,
        status: "pending",
        authUrl: res.auth_url || buildDirectOAuthUrl(provider, clientID, res.state || ""),
        localUrl: openUrl,
        state: res.state || "",
        userEmail: "",
        driveId: "",
        targetTitle,
        error: "",
      };
      if (showNotice) {
        showToast(`Opened ${provLabel} OAuth login (listening on port 53682)`, "success");
      }
      return res;
    } else if (showNotice) {
      showToast(res?.message || "Failed to start local OAuth listener on port 53682", "error");
    }
  } catch (err: any) {
    if (showNotice) {
      showToast(`Failed to start ${provLabel} OAuth listener: ${err.message}`, "error");
    }
  }
  return null;
};

export const handleOAuthLinkClick = (
  provider = "google_drive",
  targetAccount: HostAccount | null = null
): void => {
  const provLabel =
    provider === "onedrive"
      ? "Microsoft OneDrive"
      : provider === "dropbox"
      ? "Dropbox"
      : provider === "pcloud"
      ? "pCloud"
      : "Google Drive";
  if (
    oauthFlowSignal.value.status === "pending" &&
    oauthFlowSignal.value.provider === provider &&
    !targetAccount
  ) {
    showToast(`Opened ${provLabel} OAuth login (listening on port 53682)`, "success");
    return;
  }
  void ensureOAuthListener(provider, targetAccount, true);
};

export const startProviderOAuth = async (
  provider = "google_drive",
  targetAccount: HostAccount | null = null
): Promise<void> => {
  // Open window synchronously during user click to avoid popup blockers, then navigate to server-issued URL with valid CSRF state.
  const popup = window.open("about:blank", "_blank");
  const res = await ensureOAuthListener(provider, targetAccount, true);
  const targetUrl =
    (res && (res.auth_url || res.local_url)) ||
    getProviderOAuthHref(
      provider,
      targetAccount,
      false,
      oauthFlowSignal.value,
      formDataSignal.value
    );
  if (popup && !popup.closed) {
    try {
      popup.opener = null;
      popup.location.href = targetUrl;
    } catch (_) {
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    }
  } else if (targetUrl) {
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  }
};

export const stopProviderOAuth = async (
  provider = oauthFlowSignal.value.provider
): Promise<void> => {
  const stopRoute =
    provider === "onedrive"
      ? "onedrive-oauth-stop"
      : provider === "dropbox"
      ? "dropbox-oauth-stop"
      : provider === "pcloud"
      ? "pcloud-oauth-stop"
      : "google_drive-oauth-stop";
  try {
    await hostGroup.get(stopRoute, {});
  } catch (_) {}
  oauthFlowSignal.value = { ...oauthFlowSignal.value, status: "idle", error: "" };
};

export const handleManualOAuthExchange = async (
  provider = formDataSignal.value.hostname
): Promise<void> => {
  const code = oauthFlowSignal.value.manualCode.trim();
  if (!code) {
    showToast("Paste the redirected port 53682 URL, code, or JSON token first", "error");
    return;
  }
  const exchangeRoute =
    provider === "onedrive"
      ? "onedrive-oauth-exchange"
      : provider === "dropbox"
      ? "dropbox-oauth-exchange"
      : provider === "pcloud"
      ? "pcloud-oauth-exchange"
      : "google_drive-oauth-exchange";
  try {
    const res = await hostGroup.get(exchangeRoute, {
      code,
      client_id: formDataSignal.value.client_id || "",
      client_secret: formDataSignal.value.client_secret || "",
      device_id: formDataSignal.value.device_id || "",
      title: editingItemSignal.value ? editingItemSignal.value.title || "" : "",
    });
    if (res && res.status === "ok" && res.refresh_token) {
      applyCapturedOAuthToken(res, provider);
    } else {
      showToast(res?.message || "Failed to exchange authorization code", "error");
    }
  } catch (err: any) {
    showToast(`Code exchange error: ${err.message}`, "error");
  }
};

export const toggleKeyVisibility = (key: string): void => {
  visibleKeysSignal.value = {
    ...visibleKeysSignal.value,
    [key]: !visibleKeysSignal.value[key],
  };
};

export const setEditingItem = (item: HostAccount | null): void => {
  editingItemSignal.value = item;
};

export const handleOpenAddModal = (
  defaultHostname = "doodstream",
  defaultS3ProviderId?: string
): void => {
  resetTelegramAuthFlow();
  resetOAuthFlow(defaultHostname);
  const isS3 = defaultHostname === "s3";
  const s3Spec = isS3 ? getS3ProviderSpec(defaultS3ProviderId || "aws") : null;
  batch(() => {
    setEditingItem(null);
    formDataSignal.value = {
      ...EMPTY_FORM,
      hostname: defaultHostname,
      device_id: s3Spec ? s3Spec.id : "",
      host: s3Spec && s3Spec.id !== "aws" ? s3Spec.default_endpoint || "" : "",
    };
    modalOpenSignal.value = true;
  });
};

export const handleOpenEditModal = (hostname: string, account: HostAccount): void => {
  resetTelegramAuthFlow();
  resetOAuthFlow(hostname);
  batch(() => {
    setEditingItem(account);
    formDataSignal.value = {
      hostname,
      oldTitle: account.title || "",
      title: account.title || "",
      email: account.email || "",
      api_key: account.api_key || "",
      username: account.username || "",
      pass: account.pass || "",
      refresh_token: account.refresh_token || "",
      client_id: account.client_id || "",
      client_secret: account.client_secret || "",
      root_folder_id: account.root_folder_id || "",
      cookie: account.cookie || "",
      share_id: account.share_id || "",
      share_pwd: account.share_pwd || "",
      device_id: account.device_id || "",
      two_fa: account.two_fa || "",
      host: account.host || "",
      port: Number(account.port) || 21,
      secure: !!account.secure,
    };
    modalOpenSignal.value = true;
  });
  if (hostname === "telegram") {
    void checkTelegramAuthStatus(true);
  }
};

export const handleSaveAccount = async (e?: Event): Promise<void> => {
  e?.preventDefault?.();
  if (isSavingSignal.value) return;
  const form = formDataSignal.value;

  if (!form.title || !form.title.trim()) {
    showToast("Account title cannot be empty", "error");
    return;
  }

  const endpoint = editingItemSignal.value ? "update" : "add";
  const payload = { ...form };
  const wasEditing = !!editingItemSignal.value;

  isSavingSignal.value = true;
  try {
    const res = await hostGroup.get(endpoint, payload);
    if (res && res.status === "ok") {
      showToast(
        wasEditing
          ? `Updated ${form.hostname} account '${form.title}'`
          : `Added new ${form.hostname} account '${form.title}'`,
        "success"
      );
      closeModal();
      void fetchHosts();
    } else {
      showToast(res?.message || "Failed to save account", "error");
    }
  } catch (err: any) {
    showToast(`Error: ${err.message}`, "error");
  } finally {
    isSavingSignal.value = false;
  }
};

export const handleSaveHost = handleSaveAccount;

export const handleOpenDeleteModal = (
  hostname: string,
  accountOrTitle: string | HostAccount | Record<string, any>
): void => {
  const title =
    typeof accountOrTitle === "string"
      ? accountOrTitle
      : accountOrTitle?.title || accountOrTitle?.Title || "";
  batch(() => {
    itemToDeleteSignal.value = { hostname, title };
    deleteModalOpenSignal.value = true;
  });
};

export const handleConfirmDelete = async (): Promise<void> => {
  const item = itemToDeleteSignal.value;
  if (!item || !item.title) {
    showToast("Invalid account selected for deletion", "error");
    return;
  }

  isDeletingSignal.value = true;
  try {
    const res = await hostGroup.get("delete", {
      hostname: item.hostname,
      title: item.title,
    });

    if (res && res.status === "ok") {
      showToast(`Deleted ${item.hostname} account '${item.title}'`, "success");
      deleteModalOpenSignal.value = false;
      itemToDeleteSignal.value = null;
      void fetchHosts();
    } else {
      showToast(res?.message || "Failed to delete account", "error");
    }
  } catch (err: any) {
    showToast(`Delete error: ${err.message}`, "error");
  } finally {
    isDeletingSignal.value = false;
  }
};

export const confirmDelete = handleConfirmDelete;
export const openAddModal = handleOpenAddModal;
export const openEditModal = handleOpenEditModal;
export const openDeleteModal = handleOpenDeleteModal;

export const toggleVisibility = (key: string): void => {
  visibleKeysSignal.value = {
    ...visibleKeysSignal.value,
    [key]: !visibleKeysSignal.value[key],
  };
};

export const testConnection = async (hostname: string, account: HostAccount): Promise<void> => {
  const key = `${hostname}-${account.title}`;
  if (testingItemsSignal.value[key]) return;
  testingItemsSignal.value = { ...testingItemsSignal.value, [key]: true };
  try {
    const endpoint = `${hostname}-files`;
    const res = await hostGroup.get(endpoint, { title: account.title });
    if (res && res.status === "ok") {
      showToast(
        `Connection to ${account.title} (${hostname}) verified successfully!`,
        "success"
      );
    } else {
      showToast(
        `Connection failed: ${res?.message || "Invalid credentials"}`,
        "error",
        `Connection Failed — ${account.title} (${hostname})`
      );
    }
  } catch (err: any) {
    showToast(
      `Connection test failed: ${err.message}`,
      "error",
      `Connection Failed — ${account.title} (${hostname})`
    );
  } finally {
    const next = { ...testingItemsSignal.value };
    delete next[key];
    testingItemsSignal.value = next;
  }
};

export const initWebSocketListeners = (): (() => void) => {
  void fetchHosts();

  const onGDriveOAuthComplete = (msg: any) => {
    applyCapturedOAuthToken(msg, "google_drive");
  };
  const onOneDriveOAuthComplete = (msg: any) => {
    applyCapturedOAuthToken(msg, "onedrive");
  };
  const onDropboxOAuthComplete = (msg: any) => {
    applyCapturedOAuthToken(msg, "dropbox");
  };
  const onPCloudOAuthComplete = (msg: any) => {
    applyCapturedOAuthToken(msg, "pcloud");
  };
  const onSocketOpen = () => {
    void fetchHosts();
  };

  ws.on("host/google_drive-oauth-complete", onGDriveOAuthComplete);
  ws.on("host/onedrive-oauth-complete", onOneDriveOAuthComplete);
  ws.on("host/dropbox-oauth-complete", onDropboxOAuthComplete);
  ws.on("host/pcloud-oauth-complete", onPCloudOAuthComplete);
  ws.on("ws/open", onSocketOpen);

  // Poll OAuth session status while waiting for browser callback on 53682
  const timer = setInterval(async () => {
    if (oauthFlowSignal.value.status !== "pending") return;
    const prov = oauthFlowSignal.value.provider || "google_drive";
    const statusRoute =
      prov === "onedrive"
        ? "onedrive-oauth-status"
        : prov === "dropbox"
        ? "dropbox-oauth-status"
        : prov === "pcloud"
        ? "pcloud-oauth-status"
        : "google_drive-oauth-status";
    try {
      const res = await hostGroup.get(statusRoute, {});
      const sess = res?.session;
      if (!sess) return;
      if (sess.status === "completed" && (sess.refresh_token || sess.access_token)) {
        applyCapturedOAuthToken(
          {
            provider: prov,
            status: "completed",
            refresh_token: sess.refresh_token || sess.access_token,
            hostname: sess.hostname,
            drive_id: sess.drive_id,
            user_email: sess.user_email,
            target_title: sess.target_title,
            auto_saved: !!sess.target_title && !modalOpenSignal.value,
          },
          prov
        );
      } else if (sess.status === "error") {
        applyCapturedOAuthToken(
          {
            provider: prov,
            status: "error",
            error: sess.error || "OAuth error",
          },
          prov
        );
      }
    } catch (_) {}
  }, 2000);

  return () => {
    clearInterval(timer);
    ws.off("host/google_drive-oauth-complete", onGDriveOAuthComplete);
    ws.off("host/onedrive-oauth-complete", onOneDriveOAuthComplete);
    ws.off("host/dropbox-oauth-complete", onDropboxOAuthComplete);
    ws.off("host/pcloud-oauth-complete", onPCloudOAuthComplete);
    ws.off("ws/open", onSocketOpen);
  };
};

// --- Export & Import Signals ---
export const exportModalOpenSignal = signal<boolean>(false);
export const selectedExportHostsSignal = signal<string[]>([]); // array of host keys, empty = all
export const exportingLoadingSignal = signal<boolean>(false);

export const importModalOpenSignal = signal<boolean>(false);
export const importRawJSONSignal = signal<string>("");
export const importParsedConfigSignal = signal<ParsedImportConfig | null>(null);
export const importSelectedHostsSignal = signal<Record<string, boolean>>({});
export const importSelectedAccountsSignal = signal<Record<string, Record<string, boolean>>>({});
export const importModeSignal = signal<"merge" | "replace">("merge");
export const importingLoadingSignal = signal<boolean>(false);

export const openExportModal = (): void => {
  const hosts = hostsSignal.value;
  const initial: string[] = [];
  if (hosts) {
    Object.keys(hosts).forEach((k) => {
      if ((hosts[k]?.upload?.length ?? 0) > 0) {
        initial.push(k);
      }
    });
  }
  selectedExportHostsSignal.value = initial;
  exportModalOpenSignal.value = true;
};

export const closeExportModal = (): void => {
  exportModalOpenSignal.value = false;
};

export const toggleExportHost = (hostKey: string): void => {
  const current = [...selectedExportHostsSignal.value];
  const idx = current.indexOf(hostKey);
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    current.push(hostKey);
  }
  selectedExportHostsSignal.value = current;
};

export const selectAllExportHosts = (selectAll = true): void => {
  const hosts = hostsSignal.value;
  if (!selectAll || !hosts) {
    selectedExportHostsSignal.value = [];
    return;
  }
  const all: string[] = [];
  Object.keys(hosts).forEach((k) => {
    if ((hosts[k]?.upload?.length ?? 0) > 0) {
      all.push(k);
    }
  });
  selectedExportHostsSignal.value = all;
};

export const downloadExportConfig = async (): Promise<void> => {
  exportingLoadingSignal.value = true;
  try {
    const selected = selectedExportHostsSignal.value;
    const res = await hostGroup.get("export-config", { hosts: selected });
    if (res && res.status === "ok") {
      const dataStr =
        "data:text/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(res.config, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", res.filename || "uploaderplus-hosts.json");
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast(`Exported host configuration to ${res.filename}`, "success");
      exportModalOpenSignal.value = false;
    } else {
      showToast(res?.message || "Failed to export config", "error");
    }
  } catch (err: any) {
    showToast(`Export error: ${err.message}`, "error");
  } finally {
    exportingLoadingSignal.value = false;
  }
};

export const copyExportConfig = async (): Promise<void> => {
  exportingLoadingSignal.value = true;
  try {
    const selected = selectedExportHostsSignal.value;
    const res = await hostGroup.get("export-config", { hosts: selected });
    if (res && res.status === "ok") {
      const jsonText = JSON.stringify(res.config, null, 2);
      await navigator.clipboard.writeText(jsonText);
      showToast("Copied host configuration JSON to clipboard!", "success");
    } else {
      showToast(res?.message || "Failed to export config", "error");
    }
  } catch (err: any) {
    showToast(`Copy error: ${err.message}`, "error");
  } finally {
    exportingLoadingSignal.value = false;
  }
};

export const openImportModal = (): void => {
  importRawJSONSignal.value = "";
  importParsedConfigSignal.value = null;
  importSelectedHostsSignal.value = {};
  importSelectedAccountsSignal.value = {};
  importModeSignal.value = "merge";
  importModalOpenSignal.value = true;
};

export const closeImportModal = (): void => {
  importModalOpenSignal.value = false;
  importParsedConfigSignal.value = null;
};

export const parseImportJSON = (rawText: string): void => {
  importRawJSONSignal.value = rawText;
  if (!rawText || !rawText.trim()) {
    importParsedConfigSignal.value = null;
    importSelectedHostsSignal.value = {};
    importSelectedAccountsSignal.value = {};
    return;
  }
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object") {
      throw new Error("JSON must be a valid host configuration object");
    }
    const hostEntries: Record<string, ParsedImportHostEntry> = {};
    const selectedHosts: Record<string, boolean> = {};
    const selectedAccounts: Record<string, Record<string, boolean>> = {};
    const unknownHosts: string[] = [];
    let totalAccounts = 0;

    const knownProviderIds = new Set<string>([
      ...providersSignal.value.map((p) => p.id.toLowerCase()),
      ...Object.keys(hostsSignal.value || {}).map((k) => k.toLowerCase()),
    ]);

    Object.keys(parsed).forEach((k) => {
      const hLower = k.toLowerCase().trim();
      const val = parsed[k];
      let uploads: HostAccount[] = [];
      if (Array.isArray(val)) {
        uploads = val;
      } else if (val && Array.isArray(val.upload)) {
        uploads = val.upload;
      }
      if (uploads.length > 0) {
        if (knownProviderIds.size > 0 && !knownProviderIds.has(hLower)) {
          unknownHosts.push(hLower);
          return;
        }
        hostEntries[hLower] = {
          key: hLower,
          upload_url: val?.upload_url || "",
          accounts: uploads,
        };
        selectedHosts[hLower] = true;
        selectedAccounts[hLower] = {};
        uploads.forEach((acc) => {
          if (acc.title) {
            selectedAccounts[hLower][acc.title] = true;
            totalAccounts++;
          }
        });
      }
    });

    if (Object.keys(hostEntries).length === 0) {
      importParsedConfigSignal.value = {
        error:
          unknownHosts.length > 0
            ? `No recognized host providers found. Unrecognized provider key(s): ${unknownHosts.join(", ")}`
            : "No host accounts found in this JSON structure",
        hosts: {},
        totalAccounts: 0,
        unknownHosts,
      };
      return;
    }

    importSelectedHostsSignal.value = selectedHosts;
    importSelectedAccountsSignal.value = selectedAccounts;
    importParsedConfigSignal.value = {
      error: null,
      hosts: hostEntries,
      totalAccounts,
      unknownHosts,
      raw: parsed,
    };
  } catch (err: any) {
    importParsedConfigSignal.value = {
      error: `Invalid JSON: ${err.message}`,
      hosts: {},
      totalAccounts: 0,
    };
  }
};

export const handleImportFile = (file: File | null | undefined): void => {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    parseImportJSON(String(e.target?.result ?? ""));
  };
  reader.readAsText(file);
};

export const toggleImportHost = (hostKey: string, isChecked: boolean): void => {
  const currentHosts = { ...importSelectedHostsSignal.value };
  currentHosts[hostKey] = isChecked;
  importSelectedHostsSignal.value = currentHosts;

  const currentAccounts = { ...importSelectedAccountsSignal.value };
  const parsed = importParsedConfigSignal.value?.hosts?.[hostKey];
  if (parsed?.accounts) {
    const nextAccMap: Record<string, boolean> = { ...(currentAccounts[hostKey] || {}) };
    parsed.accounts.forEach((acc) => {
      if (acc.title) {
        nextAccMap[acc.title] = isChecked;
      }
    });
    currentAccounts[hostKey] = nextAccMap;
    importSelectedAccountsSignal.value = currentAccounts;
  }
};

export const toggleImportAccount = (
  hostKey: string,
  accountTitle: string,
  isChecked: boolean
): void => {
  const currentAccounts = { ...importSelectedAccountsSignal.value };
  const nextAccMap: Record<string, boolean> = { ...(currentAccounts[hostKey] || {}) };
  nextAccMap[accountTitle] = isChecked;
  currentAccounts[hostKey] = nextAccMap;
  importSelectedAccountsSignal.value = currentAccounts;

  const anySelected = Object.values(nextAccMap).some(Boolean);
  const currentHosts = { ...importSelectedHostsSignal.value };
  currentHosts[hostKey] = anySelected;
  importSelectedHostsSignal.value = currentHosts;
};

export const selectAllImport = (selectAll = true): void => {
  const parsed = importParsedConfigSignal.value;
  if (!parsed || !parsed.hosts) return;
  const hosts: Record<string, boolean> = {};
  const accounts: Record<string, Record<string, boolean>> = {};
  Object.keys(parsed.hosts).forEach((hKey) => {
    hosts[hKey] = selectAll;
    accounts[hKey] = {};
    parsed.hosts[hKey].accounts.forEach((acc) => {
      if (acc.title) {
        accounts[hKey][acc.title] = selectAll;
      }
    });
  });
  importSelectedHostsSignal.value = hosts;
  importSelectedAccountsSignal.value = accounts;
};

export const applyImportConfig = async (): Promise<void> => {
  const parsed = importParsedConfigSignal.value;
  if (!parsed || parsed.error || !parsed.raw) {
    showToast("Please provide a valid host configuration JSON file", "error");
    return;
  }

  const selectedHostsMap = importSelectedHostsSignal.value;
  const selectedHostsList = Object.keys(selectedHostsMap).filter((k) => selectedHostsMap[k]);

  if (selectedHostsList.length === 0) {
    showToast("Please select at least one host provider to import", "error");
    return;
  }

  const selectedAccountsMap = importSelectedAccountsSignal.value;
  const filteredAccountsMap: Record<string, string[]> = {};
  let totalCount = 0;

  selectedHostsList.forEach((hKey) => {
    const accMap = selectedAccountsMap[hKey] || {};
    const titles = Object.keys(accMap).filter((t) => accMap[t]);
    filteredAccountsMap[hKey] = titles;
    totalCount += titles.length;
  });

  if (totalCount === 0) {
    showToast("Please select at least one account to import", "error");
    return;
  }

  importingLoadingSignal.value = true;
  try {
    const payload = {
      config: parsed.raw,
      selected_hosts: selectedHostsList,
      selected_accounts: filteredAccountsMap,
      mode: importModeSignal.value || "merge",
    };

    const res = await hostGroup.get("import-config", payload);
    if (res && res.status === "ok") {
      if (Number(res.total_imported) === 0) {
        showToast(
          res.message || "No accounts were imported. Check that provider keys and account titles are valid.",
          "error"
        );
      } else {
        showToast(res.message || `Successfully imported ${totalCount} account(s)!`, "success");
        importModalOpenSignal.value = false;
        void fetchHosts();
      }
    } else {
      showToast(res?.message || "Failed to import host configuration", "error");
    }
  } catch (err: any) {
    showToast(`Import error: ${err.message}`, "error");
  } finally {
    importingLoadingSignal.value = false;
  }
};
