import { createSignal, onMount } from "solid-js";
import ws from "@/lib/ws";
import { showLimitsModalSignal, showToast } from "../../signals";

async function fetchInitialLimits(
  setUlLimitKB: (v: number) => void,
  setMaxActiveUL: (v: number) => void,
  setLoading: (v: boolean) => void,
  isActive: () => boolean
): Promise<void> {
  try {
    const res = await ws.request("settings/get", {});
    if (!isActive() || res?.status !== "ok" || !res.settings) return;
    const s = res.settings;
    if (typeof s.GlobalUploadLimit === "number" && s.GlobalUploadLimit >= 0) {
      setUlLimitKB(Math.round(s.GlobalUploadLimit / 1024));
    }
    if (typeof s.MaxActiveUploads === "number" && s.MaxActiveUploads > 0) {
      setMaxActiveUL(Math.max(1, Math.min(50, Math.round(s.MaxActiveUploads))));
    }
  } catch (_) {
  } finally {
    if (isActive()) setLoading(false);
  }
}

async function submitUploadLimits(
  ulLimitKB: number,
  maxActiveUL: number,
  onSuccess: () => void
): Promise<void> {
  const safeUlKB = Math.max(0, Number(ulLimitKB) || 0);
  const safeMaxUL = Math.max(1, Math.min(50, Math.round(Number(maxActiveUL) || 5)));
  const res = await ws.request("upload/set-limits", {
    uploadLimit: safeUlKB * 1024,
    maxActiveUploads: safeMaxUL,
  });
  if (res?.status !== "ok") {
    showToast(res?.message || res?.error || "Failed updating upload limits", "error");
    return;
  }
  onSuccess();
  showToast("Upload speed & queue limits updated!");
}

async function saveLimitsFlow(
  ulLimitKB: number,
  maxActiveUL: number,
  setSaving: (v: boolean) => void,
  closeModal: () => void
): Promise<void> {
  setSaving(true);
  try {
    await submitUploadLimits(ulLimitKB, maxActiveUL, closeModal);
  } catch (err: any) {
    showToast(err?.message || "Failed updating upload limits", "error");
  } finally {
    setSaving(false);
  }
}

export function useUploadLimits() {
  const [ulLimitKB, setUlLimitKB] = createSignal(0);
  const [maxActiveUL, setMaxActiveUL] = createSignal(5);
  const [loadingLimits, setLoadingLimits] = createSignal(true);
  const [saving, setSaving] = createSignal(false);

  onMount(() => {
    let active = true;
    void fetchInitialLimits(setUlLimitKB, setMaxActiveUL, setLoadingLimits, () => active);
    return () => { active = false; };
  });

  const closeModal = () => { showLimitsModalSignal.value = false; };
  const handleSaveLimits = async () => {
    if (!loadingLimits() && !saving()) await saveLimitsFlow(ulLimitKB(), maxActiveUL(), setSaving, closeModal);
  };

  return { ulLimitKB, setUlLimitKB, maxActiveUL, setMaxActiveUL, loadingLimits, saving, closeModal, handleSaveLimits };
}

export type UploadLimitsController = ReturnType<typeof useUploadLimits>;
