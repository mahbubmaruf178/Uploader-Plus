/**
 * Account modal lifecycle, CRUD actions, and WebSocket listener wiring.
 */

import { batch } from "@/lib/signal";
import { getS3ProviderSpec } from "@/lib/providers";
import ws from "@/lib/ws";
import type { HostAccount } from "@/types/app";
import { EMPTY_FORM } from "./helpers";
import {
  applyCapturedOAuthToken,
  createOAuthPollingController,
  resetOAuthFlow,
} from "./oauth";
import { fetchHosts } from "./quotaActions";
import {
  clearToastTimer,
  deleteModalOpenSignal,
  editingItemSignal,
  formDataSignal,
  hostGroup,
  isDeletingSignal,
  isSavingSignal,
  itemToDeleteSignal,
  modalOpenSignal,
  setEditingItem,
  showToast,
} from "./state";
import { checkTelegramAuthStatus, resetTelegramAuthFlow } from "./telegramAuth";

export const closeModal = (): void => {
  resetTelegramAuthFlow();
  resetOAuthFlow();
  modalOpenSignal.value = false;
  editingItemSignal.value = null;
  formDataSignal.value = { ...EMPTY_FORM };
};

export const handleOpenAddModal = (
  defaultHostname = "doodstream",
  defaultS3ProviderId?: string
): void => {
  resetTelegramAuthFlow();
  resetOAuthFlow(defaultHostname);
  const s3Spec =
    defaultHostname === "s3" ? getS3ProviderSpec(defaultS3ProviderId || "aws") : null;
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

  const wasEditing = !!editingItemSignal.value;
  isSavingSignal.value = true;
  try {
    const res = await hostGroup.get(wasEditing ? "update" : "add", { ...form });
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

export const initWebSocketListeners = (): (() => void) => {
  void fetchHosts();

  const onGDriveOAuthComplete = (msg: any) => applyCapturedOAuthToken(msg, "google_drive");
  const onOneDriveOAuthComplete = (msg: any) => applyCapturedOAuthToken(msg, "onedrive");
  const onDropboxOAuthComplete = (msg: any) => applyCapturedOAuthToken(msg, "dropbox");
  const onPCloudOAuthComplete = (msg: any) => applyCapturedOAuthToken(msg, "pcloud");
  const onSocketOpen = () => void fetchHosts();

  ws.on("host/google_drive-oauth-complete", onGDriveOAuthComplete);
  ws.on("host/onedrive-oauth-complete", onOneDriveOAuthComplete);
  ws.on("host/dropbox-oauth-complete", onDropboxOAuthComplete);
  ws.on("host/pcloud-oauth-complete", onPCloudOAuthComplete);
  ws.on("ws/open", onSocketOpen);

  const disposeOAuthPoll = createOAuthPollingController();

  return () => {
    disposeOAuthPoll();
    clearToastTimer();
    ws.off("host/google_drive-oauth-complete", onGDriveOAuthComplete);
    ws.off("host/onedrive-oauth-complete", onOneDriveOAuthComplete);
    ws.off("host/dropbox-oauth-complete", onDropboxOAuthComplete);
    ws.off("host/pcloud-oauth-complete", onPCloudOAuthComplete);
    ws.off("ws/open", onSocketOpen);
  };
};
