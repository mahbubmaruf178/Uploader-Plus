/**
 * OAuth 2.0 browser-flow management, token capture, and pending-session polling.
 */

import { createEffect, createMemo, createRoot, onCleanup } from "solid-js";
import { batch } from "@/lib/signal";
import type { HostAccount } from "@/types/app";
import { buildDirectOAuthUrl, getProviderOAuthHref } from "./helpers";
import { fetchHosts } from "./quotaActions";
import {
  editingItemSignal,
  formDataSignal,
  getDefaultOAuthLocalUrl,
  hostGroup,
  modalOpenSignal,
  oauthFlowSignal,
  showToast,
} from "./state";

interface OAuthProviderConfig {
  shortLabel: string;
  fullLabel: string;
  routePrefix: string;
}

const OAUTH_PROVIDER_CONFIG: Record<string, OAuthProviderConfig> = {
  google_drive: {
    shortLabel: "Google Drive",
    fullLabel: "Google Drive",
    routePrefix: "google_drive",
  },
  onedrive: {
    shortLabel: "OneDrive",
    fullLabel: "Microsoft OneDrive",
    routePrefix: "onedrive",
  },
  dropbox: {
    shortLabel: "Dropbox",
    fullLabel: "Dropbox",
    routePrefix: "dropbox",
  },
  pcloud: {
    shortLabel: "pCloud",
    fullLabel: "pCloud",
    routePrefix: "pcloud",
  },
};

const getOAuthConfig = (provider: string): OAuthProviderConfig =>
  OAUTH_PROVIDER_CONFIG[provider] || OAUTH_PROVIDER_CONFIG.google_drive;

export const stopProviderOAuth = async (
  provider = oauthFlowSignal.value.provider
): Promise<void> => {
  const { routePrefix } = getOAuthConfig(provider);
  try {
    await hostGroup.get(`${routePrefix}-oauth-stop`, {});
  } catch (_) {}
  oauthFlowSignal.value = { ...oauthFlowSignal.value, status: "idle", error: "" };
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

export const applyCapturedOAuthToken = (
  payload: Record<string, any> | null | undefined,
  fallbackProvider = "google_drive"
): void => {
  if (!payload) return;
  const prov =
    payload.provider || fallbackProvider || oauthFlowSignal.value.provider || "google_drive";
  const provLabel = getOAuthConfig(prov).shortLabel;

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

  if (!payload.refresh_token) return;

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

  const emailSuffix = payload.user_email ? ` for ${payload.user_email}` : "";
  if (payload.auto_saved) {
    showToast(`Captured & saved fresh ${provLabel} token${emailSuffix}!`, "success");
    void fetchHosts();
  } else {
    showToast(
      `Captured fresh ${provLabel} Token${payload.user_email ? ` (${payload.user_email})` : ""}!`,
      "success"
    );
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
    : editingItemSignal.value?.title || "";
  const { fullLabel, routePrefix } = getOAuthConfig(provider);
  const defaultLocal = getDefaultOAuthLocalUrl(provider);

  try {
    const res = await hostGroup.get(`${routePrefix}-oauth-start`, {
      client_id: clientID,
      client_secret: clientSecret,
      title: targetTitle,
    });
    if (res && res.status === "ok") {
      oauthFlowSignal.value = {
        ...oauthFlowSignal.value,
        provider,
        status: "pending",
        authUrl: res.auth_url || buildDirectOAuthUrl(provider, clientID, res.state || ""),
        localUrl: res.local_url || defaultLocal,
        state: res.state || "",
        userEmail: "",
        driveId: "",
        targetTitle,
        error: "",
      };
      if (showNotice) {
        showToast(`Opened ${fullLabel} OAuth login (listening on port 53682)`, "success");
      }
      return res;
    }
    if (showNotice) {
      showToast(res?.message || "Failed to start local OAuth listener on port 53682", "error");
    }
  } catch (err: any) {
    if (showNotice) {
      showToast(`Failed to start ${fullLabel} OAuth listener: ${err.message}`, "error");
    }
  }
  return null;
};

export const handleOAuthLinkClick = (
  provider = "google_drive",
  targetAccount: HostAccount | null = null
): void => {
  const { fullLabel } = getOAuthConfig(provider);
  if (
    oauthFlowSignal.value.status === "pending" &&
    oauthFlowSignal.value.provider === provider &&
    !targetAccount
  ) {
    showToast(`Opened ${fullLabel} OAuth login (listening on port 53682)`, "success");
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

export const handleManualOAuthExchange = async (
  provider = formDataSignal.value.hostname
): Promise<void> => {
  const code = oauthFlowSignal.value.manualCode.trim();
  if (!code) {
    showToast("Paste the redirected port 53682 URL, code, or JSON token first", "error");
    return;
  }
  const { routePrefix } = getOAuthConfig(provider);
  try {
    const res = await hostGroup.get(`${routePrefix}-oauth-exchange`, {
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

/**
 * Polls OAuth session status strictly while oauthFlowSignal.status === "pending",
 * guarded by `inFlight` to prevent overlapping requests.
 */
export const createOAuthPollingController = (): (() => void) => {
  let inFlight = false;

  return createRoot((dispose) => {
    const isOAuthPending = createMemo(() => oauthFlowSignal.value.status === "pending");

    createEffect(() => {
      if (!isOAuthPending()) return;

      const pollOAuthStatus = async () => {
        if (inFlight || oauthFlowSignal.value.status !== "pending") return;
        inFlight = true;
        const prov = oauthFlowSignal.value.provider || "google_drive";
        const { routePrefix } = getOAuthConfig(prov);
        try {
          const res = await hostGroup.get(`${routePrefix}-oauth-status`, {});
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
        } catch (_) {
        } finally {
          inFlight = false;
        }
      };

      const timer = setInterval(() => void pollOAuthStatus(), 2000);
      onCleanup(() => {
        clearInterval(timer);
      });
    });

    return dispose;
  });
};
