import { signal } from "@/lib/signal";
import ws from "@/lib/ws";
import type { UpdateInfo } from "@/types/app";

export interface UpdateProgressState {
  stage?: string;
  percent?: number;
  message?: string;
}

export const checkingUpdateSignal = signal<boolean>(false);
export const updateResultSignal = signal<UpdateInfo | null>(null);
export const updateErrorSignal = signal<string | null>(null);
export const updateProgressSignal = signal<UpdateProgressState | null>(null);

export function onUpdateProgress(payload: any): void {
  const data = payload?.data || payload;
  if (!data) return;
  updateProgressSignal.value = data;
  if (data.stage === "restarting") {
    setTimeout(() => window.location.reload(), 3000);
  }
}

export async function checkForUpdates(): Promise<void> {
  if (checkingUpdateSignal.value) return;
  checkingUpdateSignal.value = true;
  updateErrorSignal.value = null;
  updateProgressSignal.value = null;
  try {
    const res = await ws.request("system/update-check", { force: true });
    if (res && res.status === "ok") updateResultSignal.value = res;
    else updateErrorSignal.value = res?.message || "Failed to check for updates.";
  } catch (err: any) {
    updateErrorSignal.value = err?.message || "Failed to check for updates.";
  } finally {
    checkingUpdateSignal.value = false;
  }
}

function handleApplyResponse(res: any, resObj: UpdateInfo): void {
  if (res && res.status !== "ok") {
    updateErrorSignal.value = res.message || "Update failed.";
    updateProgressSignal.value = null;
  } else if (res && res.updated === false) {
    updateProgressSignal.value = null;
    updateResultSignal.value = { ...resObj, update_available: false };
  }
}

export async function applySoftwareUpdate(): Promise<void> {
  const resObj = updateResultSignal.value;
  const stage = updateProgressSignal.value?.stage;
  if (!resObj?.update_available || stage === "downloading" || stage === "restarting") return;
  updateErrorSignal.value = null;
  updateProgressSignal.value = {
    stage: "downloading",
    percent: 0,
    message: `Starting download for v${resObj.latest_version}...`,
  };
  try {
    const res = await ws.request("system/update-apply", { restart: true });
    handleApplyResponse(res, resObj);
  } catch (err: any) {
    updateErrorSignal.value = err?.message || "Update failed.";
    updateProgressSignal.value = null;
  }
}

export function createUpdateBindings() {
  return {
    checkingUpdate: () => checkingUpdateSignal.value,
    updateResult: () => updateResultSignal.value,
    updateError: () => updateErrorSignal.value,
    updateProgress: () => updateProgressSignal.value,
    handleCheckUpdate: checkForUpdates,
    handleApplyUpdate: applySoftwareUpdate,
  };
}
