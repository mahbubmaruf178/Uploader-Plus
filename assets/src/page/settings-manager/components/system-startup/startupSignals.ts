import { createEffect } from "solid-js";
import { signal } from "@/lib/signal";
import { autostartSignal, updateAutostart } from "../../signals";

const METHOD_LABELS: Record<string, string> = {
  "windows-registry-run": "Windows Startup Registry (HKCU\\...\\Run)",
  "systemd-user": "Linux systemd --user Service",
  "xdg-autostart": "Linux XDG Desktop Autostart",
  "macos-launchagent": "macOS LaunchAgent",
  unsupported: "Unsupported Platform",
};

export const startupModeSignal = signal<string>("desktop");
export const startupMinimizedSignal = signal<boolean>(true);
export const startupHostSignal = signal<string>("127.0.0.1");
export const startupPortSignal = signal<number | string>(8080);
export const startupDraftDirtySignal = signal<boolean>(false);

function setDraft<T>(sig: { value: T }, val: T): void {
  sig.value = val;
  startupDraftDirtySignal.value = true;
}

export function createStartupDraftBindings() {
  return {
    mode: () => startupModeSignal.value,
    setMode: (v: string) => setDraft(startupModeSignal, v),
    minimized: () => startupMinimizedSignal.value,
    setMinimized: (v: boolean) => setDraft(startupMinimizedSignal, v),
    host: () => startupHostSignal.value,
    setHost: (v: string) => setDraft(startupHostSignal, v),
    port: () => startupPortSignal.value,
    setPort: (v: number | string) => setDraft(startupPortSignal, v),
  };
}

export function syncAutostartDraft(): void {
  createEffect(() => {
    const info = autostartSignal.value;
    if (!info || startupDraftDirtySignal.value) return;
    if (info.mode) startupModeSignal.value = info.mode;
    if (typeof info.minimized === "boolean") startupMinimizedSignal.value = info.minimized;
    if (info.host) startupHostSignal.value = info.host;
    if (info.port) startupPortSignal.value = info.port;
  });
}

export function resolveStartupPort(): number {
  const raw = startupPortSignal.value;
  const parsed = Number(raw);
  if (raw === "" || !Number.isFinite(parsed) || parsed < 1) return 8080;
  return Math.max(1, Math.min(65535, Math.round(parsed)));
}

export async function saveAutostartConfig(nextEnabled: boolean): Promise<void> {
  const cleanHost = startupHostSignal.value.trim() || "127.0.0.1";
  const cleanPort = resolveStartupPort();
  startupHostSignal.value = cleanHost;
  startupPortSignal.value = cleanPort;
  await updateAutostart({
    enabled: nextEnabled,
    mode: startupModeSignal.value,
    minimized: startupMinimizedSignal.value,
    host: cleanHost,
    port: cleanPort,
  });
  startupDraftDirtySignal.value = false;
}

export function getMethodLabel(): string {
  const m = autostartSignal.value?.method;
  return (m && METHOD_LABELS[m]) || m || "Detecting...";
}

export function computeOptionsDirty(): boolean {
  const cur = autostartSignal.value;
  if (!cur?.enabled) return false;
  const mode = startupModeSignal.value;
  return Boolean(
    mode !== cur.mode ||
      (mode === "desktop" && startupMinimizedSignal.value !== Boolean(cur.minimized)) ||
      (startupHostSignal.value.trim() || "127.0.0.1") !== (cur.host || "127.0.0.1") ||
      (Number(startupPortSignal.value) || 8080) !== (cur.port || 8080)
  );
}
