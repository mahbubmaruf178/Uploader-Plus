/**
 * Shared state signals, types, and UI helper mutators for Host Manager.
 */

import type { JSX } from "solid-js";
import { signal } from "@/lib/signal";
import { showAlert } from "@/lib/dialog";
import ws from "@/lib/ws";
import type { HostAccount, HostServiceConfig } from "@/types/app";
import {
  EMPTY_FORM,
  INITIAL_TELEGRAM_AUTH,
  type HostFormState,
  type OAuthFlowState,
  type TelegramAuthFlowState,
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

export const hostGroup = ws.group("host");

export const getDefaultOAuthLocalUrl = (provider: string): string =>
  provider === "onedrive" || provider === "dropbox" || provider === "pcloud"
    ? "http://localhost:53682/"
    : "http://127.0.0.1:53682/";

// --- Core Host & Modal Signals ---
export const hostsSignal = signal<Record<string, HostServiceConfig> | null>(null);
export const loadingSignal = signal<boolean>(true);
export const searchQuerySignal = signal<string>("");
export const categoryFilterSignal = signal<HostCategoryFilter>("all");
export const toastSignal = signal<HostToast | null>(null);

export const visibleKeysSignal = signal<Record<string, boolean>>({});
export const modalOpenSignal = signal<boolean>(false);
export const editingItemSignal = signal<HostAccount | null>(null);
export const formDataSignal = signal<HostFormState>({ ...EMPTY_FORM });

export const deleteModalOpenSignal = signal<boolean>(false);
export const itemToDeleteSignal = signal<DeleteHostItem | null>(null);
export const isDeletingSignal = signal<boolean>(false);
export const isSavingSignal = signal<boolean>(false);
export const testingItemsSignal = signal<Record<string, boolean>>({});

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

export const telegramAuthSignal = signal<TelegramAuthFlowState>({ ...INITIAL_TELEGRAM_AUTH });

// --- Export & Import Signals ---
export const exportModalOpenSignal = signal<boolean>(false);
export const selectedExportHostsSignal = signal<string[]>([]);
export const exportingLoadingSignal = signal<boolean>(false);

export const importModalOpenSignal = signal<boolean>(false);
export const importRawJSONSignal = signal<string>("");
export const importParsedConfigSignal = signal<ParsedImportConfig | null>(null);
export const importSelectedHostsSignal = signal<Record<string, boolean>>({});
export const importSelectedAccountsSignal = signal<Record<string, Record<string, boolean>>>({});
export const importModeSignal = signal<"merge" | "replace">("merge");
export const importingLoadingSignal = signal<boolean>(false);

// --- Signal Mutators ---
export const updateFormData = (patch: Partial<HostFormState>): void => {
  formDataSignal.value = { ...formDataSignal.value, ...patch };
};

export const updateOAuthFlow = (patch: Partial<OAuthFlowState>): void => {
  oauthFlowSignal.value = { ...oauthFlowSignal.value, ...patch };
};

export const updateTelegramAuth = (patch: Partial<TelegramAuthFlowState>): void => {
  telegramAuthSignal.value = { ...telegramAuthSignal.value, ...patch };
};

export const toggleKeyVisibility = (key: string): void => {
  visibleKeysSignal.value = {
    ...visibleKeysSignal.value,
    [key]: !visibleKeysSignal.value[key],
  };
};

export const toggleVisibility = (key: string): void => {
  toggleKeyVisibility(key);
};

export const setEditingItem = (item: HostAccount | null): void => {
  editingItemSignal.value = item;
};

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const clearToastTimer = (): void => {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
};

export const showToast = (message: string, type = "success", title?: string): void => {
  clearToastTimer();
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
    toastTimer = null;
    toastSignal.value = null;
  }, 4000);
};
