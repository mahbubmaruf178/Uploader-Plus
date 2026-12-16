import { createSignal, onCleanup, onMount, type Setter } from "solid-js";
import ws from "@/lib/ws";
import { showLimitsModalSignal, showNotification } from "../../signals";
import { clampMaxActive } from "./constants";

interface LimitSetters {
  setDlLimitKB: Setter<number>;
  setUlLimitKB: Setter<number>;
  setMaxActiveDL: Setter<number>;
  setLoadingLimits: Setter<boolean>;
}

async function fetchInitialLimits(setters: LimitSetters, isActive: () => boolean) {
  try {
    const res = await ws.request("settings/get", {});
    const s = res?.status === "ok" ? res.settings : null;
    if (!isActive() || !s) return;
    if (typeof s.GlobalDownloadLimit === "number" && s.GlobalDownloadLimit >= 0) {
      setters.setDlLimitKB(Math.round(s.GlobalDownloadLimit / 1024));
    }
    if (typeof s.GlobalUploadLimit === "number" && s.GlobalUploadLimit >= 0) {
      setters.setUlLimitKB(Math.round(s.GlobalUploadLimit / 1024));
    }
    if (typeof s.MaxActiveDownloads === "number" && s.MaxActiveDownloads > 0) {
      setters.setMaxActiveDL(clampMaxActive(s.MaxActiveDownloads));
    }
  } catch {
    // Keep defaults if settings/get fails
  } finally {
    if (isActive()) setters.setLoadingLimits(false);
  }
}

async function submitLimits(dlKB: number, ulKB: number, maxActive: number, onDone: () => void) {
  try {
    const res = await ws.request("download/set_limits", {
      downloadLimit: Math.max(0, Number(dlKB) || 0) * 1024,
      uploadLimit: Math.max(0, Number(ulKB) || 0) * 1024,
      maxActiveDownloads: clampMaxActive(Number(maxActive)),
    });
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed updating speed limits", "error");
      return;
    }
    onDone();
    showNotification("Bandwidth & queue limits updated!");
  } catch (err: unknown) {
    showNotification((err as Error)?.message || "Failed updating speed limits", "error");
  }
}

export function useLimitsModal() {
  const [dlLimitKB, setDlLimitKB] = createSignal(0);
  const [ulLimitKB, setUlLimitKB] = createSignal(0);
  const [maxActiveDL, setMaxActiveDL] = createSignal(5);
  const [loadingLimits, setLoadingLimits] = createSignal(true);

  let active = true;
  onCleanup(() => { active = false; });
  onMount(() => {
    void fetchInitialLimits({ setDlLimitKB, setUlLimitKB, setMaxActiveDL, setLoadingLimits }, () => active);
  });

  const closeModal = () => { showLimitsModalSignal.value = false; };
  const handleSaveLimits = () => {
    if (!loadingLimits()) void submitLimits(dlLimitKB(), ulLimitKB(), maxActiveDL(), closeModal);
  };

  return { dlLimitKB, setDlLimitKB, ulLimitKB, setUlLimitKB, maxActiveDL, setMaxActiveDL, loadingLimits, closeModal, handleSaveLimits };
}
