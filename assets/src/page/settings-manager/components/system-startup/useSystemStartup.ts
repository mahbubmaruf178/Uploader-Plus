import { onCleanup, onMount } from "solid-js";
import ws from "@/lib/ws";
import { autostartSignal, fetchAutostartStatus } from "../../signals";
import {
  computeOptionsDirty,
  createStartupDraftBindings,
  getMethodLabel,
  resolveStartupPort,
  saveAutostartConfig,
  syncAutostartDraft,
} from "./startupSignals";
import {
  createUpdateBindings,
  onUpdateProgress,
  type UpdateProgressState,
} from "./updateActions";

export type { UpdateProgressState };

function registerStartupLifecycle(): void {
  onMount(() => {
    ws.on("system/update-progress", onUpdateProgress);
    if (!autostartSignal.value) void fetchAutostartStatus();
  });
  onCleanup(() => {
    ws.off("system/update-progress", onUpdateProgress);
  });
}

export function useSystemStartup() {
  registerStartupLifecycle();
  syncAutostartDraft();

  return {
    ...createStartupDraftBindings(),
    ...createUpdateBindings(),
    resolvePort: resolveStartupPort,
    handleToggle: (nextEnabled: boolean) => saveAutostartConfig(nextEnabled),
    handleApplyOptions: () => saveAutostartConfig(true),
    info: () => autostartSignal.value,
    enabled: () => Boolean(autostartSignal.value?.enabled),
    supported: () => (autostartSignal.value ? autostartSignal.value.supported !== false : true),
    methodLabel: getMethodLabel,
    optionsDirty: computeOptionsDirty,
  };
}

export type SystemStartupController = ReturnType<typeof useSystemStartup>;
