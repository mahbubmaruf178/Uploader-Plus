import { createMemo, createSignal, onCleanup, onMount } from "solid-js";
import ws from "@/lib/ws";
import type { ClientErrorRecord } from "@/types/app";
import { CONFIG_TOML_SPEC } from "../../helpers";
import { latencySignal, settingsSignal } from "../../signals";

export function formatLiveToml(settings: Record<string, any> | null): string {
  if (!settings) return "Loading config.toml...";
  return Object.entries(settings)
    .map(([k, v]) => `${k} = ${typeof v === "string" ? `"${v}"` : v}`)
    .join("\n");
}

export function getLatencyClass(lat: number | null): string {
  if (lat === null) return "text-slate-500";
  if (lat < 50) return "text-emerald-400";
  if (lat < 150) return "text-amber-400";
  return "text-rose-400";
}

function useClientErrorsState() {
  const [clientErrors, setClientErrors] = createSignal<ClientErrorRecord[]>([]);
  const [loadingClientErrors, setLoadingClientErrors] = createSignal(false);
  const [expandedErrId, setExpandedErrId] = createSignal<number | null>(null);

  const loadClientErrors = async () => {
    setLoadingClientErrors(true);
    try {
      const res = await ws.request("system/client-errors-list", { limit: 30 });
      if (res?.status === "ok" && Array.isArray(res.errors)) setClientErrors(res.errors);
    } catch (_) {} finally {
      setLoadingClientErrors(false);
    }
  };

  const handleClearClientErrors = async () => {
    try {
      const res = await ws.request("system/client-errors-clear", {});
      if (res?.status === "ok") {
        setClientErrors([]);
        setExpandedErrId(null);
      }
    } catch (_) {}
  };

  return { clientErrors, setClientErrors, loadingClientErrors, expandedErrId, setExpandedErrId, loadClientErrors, handleClearClientErrors };
}

function useClientErrorsSync(
  setClientErrors: (fn: (prev: ClientErrorRecord[]) => ClientErrorRecord[]) => void,
  loadClientErrors: () => Promise<void>
) {
  const onNewErr = (data: any) => {
    if (data?.error) setClientErrors((prev) => [data.error, ...prev].slice(0, 30));
  };
  onMount(() => {
    void loadClientErrors();
    ws.on("system/client-error-logged", onNewErr);
  });
  onCleanup(() => ws.off("system/client-error-logged", onNewErr));
}

function useTomlViewerState() {
  const [copiedLive, setCopiedLive] = createSignal(false);
  const [copiedSpec, setCopiedSpec] = createSignal(false);
  const [activeView, setActiveView] = createSignal<"spec" | "live">("spec");
  const liveTomlPreview = createMemo(() => formatLiveToml(settingsSignal.value));

  const handleCopyLiveToml = () => {
    if (!settingsSignal.value) return;
    void navigator.clipboard.writeText(formatLiveToml(settingsSignal.value) + "\n");
    setCopiedLive(true);
    setTimeout(() => setCopiedLive(false), 2000);
  };

  const handleCopySpec = () => {
    void navigator.clipboard.writeText(CONFIG_TOML_SPEC);
    setCopiedSpec(true);
    setTimeout(() => setCopiedSpec(false), 2000);
  };

  return { copiedLive, copiedSpec, activeView, setActiveView, liveTomlPreview, handleCopyLiveToml, handleCopySpec };
}

export function useDiagnostics() {
  const errors = useClientErrorsState();
  useClientErrorsSync(errors.setClientErrors, errors.loadClientErrors);
  const toml = useTomlViewerState();
  return {
    ...errors,
    ...toml,
    latencyClass: () => getLatencyClass(latencySignal.value),
  };
}

export type DiagnosticsController = ReturnType<typeof useDiagnostics>;
