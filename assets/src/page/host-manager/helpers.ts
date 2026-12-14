import type { JSX } from "solid-js";
import { getProviderBadge } from "@/lib/providers";
import type { HostAccount } from "@/types/app";

export interface HostMetaEntry {
  label: string;
  icon: (cls?: string) => JSX.Element;
  badge: string;
}

export interface HostFormState {
  hostname: string;
  oldTitle: string;
  title: string;
  email: string;
  api_key: string;
  username: string;
  pass: string;
  refresh_token: string;
  client_id: string;
  client_secret: string;
  root_folder_id: string;
  cookie: string;
  share_id: string;
  share_pwd: string;
  device_id: string;
  two_fa: string;
  host: string;
  port: number;
  secure: boolean;
  [key: string]: any;
}

export interface OAuthFlowState {
  provider: string;
  status: "idle" | "pending" | "completed" | "error" | string;
  authUrl: string;
  localUrl: string;
  state: string;
  userEmail: string;
  driveId: string;
  targetTitle: string;
  error: string;
  manualCode: string;
  showManual: boolean;
}

export interface TelegramUserInfo {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  is_premium?: boolean;
  max_file_size_bytes?: number;
}

export interface TelegramChatItem {
  id: string;
  title: string;
  username?: string;
  type: "saved" | "channel" | "group" | "user" | string;
  can_post?: boolean;
}

export interface TelegramAuthFlowState {
  stage: "idle" | "sending" | "code_sent" | "verifying" | "2fa_required" | "authorized" | "error";
  authId: string;
  deliveryType: string;
  code: string;
  password: string;
  passwordHint: string;
  error: string;
  user: TelegramUserInfo | null;
  chats: TelegramChatItem[];
  loadingChats: boolean;
  checkingStatus: boolean;
}

export const INITIAL_TELEGRAM_AUTH: TelegramAuthFlowState = {
  stage: "idle",
  authId: "",
  deliveryType: "",
  code: "",
  password: "",
  passwordHint: "",
  error: "",
  user: null,
  chats: [],
  loadingChats: false,
  checkingStatus: false,
};

export const getHostMeta = (key: string): HostMetaEntry => {
  const b = getProviderBadge(key);
  return {
    label: b.label,
    icon: (cls = "w-4 h-4") => b.icon(cls),
    badge: b.badge,
  };
};

export const EMPTY_FORM: HostFormState = {
  hostname: "doodstream",
  oldTitle: "",
  title: "",
  email: "",
  api_key: "",
  username: "",
  pass: "",
  refresh_token: "",
  client_id: "",
  client_secret: "",
  root_folder_id: "",
  cookie: "",
  share_id: "",
  share_pwd: "",
  device_id: "",
  two_fa: "",
  host: "",
  port: 21,
  secure: false,
};

/**
 * Builds the OAuth 2.0 authorization URL for Google Drive, OneDrive, Dropbox, or pCloud.
 */
export const buildDirectOAuthUrl = (
  provider = "google_drive",
  customClientId = "",
  state = ""
): string => {
  const cid = (customClientId || "").trim();
  if (provider === "onedrive") {
    const effectiveCid = cid || "b15665d9-eda6-4092-8539-0eec376afd59";
    const params = new URLSearchParams({
      client_id: effectiveCid,
      redirect_uri: "http://localhost:53682/",
      response_type: "code",
      scope:
        "Files.Read Files.ReadWrite Files.Read.All Files.ReadWrite.All Sites.Read.All offline_access",
      state: state || "od_up",
    });
    return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
  }
  if (provider === "dropbox") {
    const effectiveCid = cid || "5jcck7diasz0rqy";
    const params = new URLSearchParams({
      client_id: effectiveCid,
      redirect_uri: "http://localhost:53682/",
      response_type: "code",
      token_access_type: "offline",
      state: state || "dbx_up",
    });
    return `https://www.dropbox.com/oauth2/authorize?${params.toString()}`;
  }
  if (provider === "pcloud") {
    const effectiveCid = cid || "DnONSzyJXpm";
    const params = new URLSearchParams({
      client_id: effectiveCid,
      redirect_uri: "http://localhost:53682/",
      response_type: "code",
      state: state || "pcld_up",
    });
    return `https://my.pcloud.com/oauth2/authorize?${params.toString()}`;
  }
  const effectiveCid = cid || "202264815644.apps.googleusercontent.com";
  const params = new URLSearchParams({
    access_type: "offline",
    client_id: effectiveCid,
    prompt: "consent",
    redirect_uri: "http://127.0.0.1:53682/",
    response_type: "code",
    scope: "https://www.googleapis.com/auth/drive",
    state: state || "gd_up",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
};

/**
 * Resolves the active OAuth authorization link for a provider account or modal form.
 */
export const getProviderOAuthHref = (
  provider = "google_drive",
  targetAccount: HostAccount | null = null,
  preferLocal = false,
  oauthFlow: Partial<OAuthFlowState> = {},
  formData: Record<string, any> = {}
): string => {
  const clientID = targetAccount ? targetAccount.client_id || "" : formData.client_id || "";
  const defaultLocal =
    provider === "onedrive" || provider === "dropbox" || provider === "pcloud"
      ? "http://localhost:53682/"
      : "http://127.0.0.1:53682/";
  if (oauthFlow.status === "pending" && oauthFlow.provider === provider) {
    if (preferLocal) {
      return oauthFlow.localUrl || defaultLocal;
    }
    return oauthFlow.authUrl || oauthFlow.localUrl || buildDirectOAuthUrl(provider, clientID, oauthFlow.state);
  }
  return buildDirectOAuthUrl(provider, clientID, oauthFlow.state);
};
