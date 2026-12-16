import { showConfirm } from "@/lib/dialog";
import { isDirtySignal, resetToDefaults, restartApplication } from "../../signals";

export async function confirmResetDefaults() {
  const ok = await showConfirm({
    title: "Restore Factory Defaults",
    message: "Are you sure you want to restore all settings to their recommended factory defaults?",
    confirmText: "Restore Defaults",
    variant: "warning",
  });
  if (ok) void resetToDefaults();
}

export async function confirmRestartApp() {
  const dirty = isDirtySignal.value;
  const ok = await showConfirm({
    title: "Restart Uploader Plus",
    message: dirty
      ? "Save unsaved changes and restart Uploader Plus now? Active transfers will automatically recover after restart."
      : "Restart Uploader Plus now? Saved downloads and settings will automatically recover.",
    confirmText: dirty ? "Save & Restart" : "Restart App",
    variant: "warning",
  });
  if (ok) {
    void restartApplication({ saveFirst: dirty, reason: "Applying updated settings from UI" });
  }
}
