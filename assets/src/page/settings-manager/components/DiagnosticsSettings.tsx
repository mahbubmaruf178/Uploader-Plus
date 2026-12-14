import { For, Show, createMemo, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import type { ClientErrorRecord } from "@/types/app";
import {
  settingsSignal,
  systemInfoSignal,
  testRunningSignal,
  testLogsSignal,
  latencySignal,
  triggerTest,
  clearTestLogs,
} from "../signals";
import { CONFIG_TOML_SPEC } from "../helpers";

export default function DiagnosticsSettings(): JSX.Element {
  const [copiedLive, setCopiedLive] = createSignal(false);
  const [copiedSpec, setCopiedSpec] = createSignal(false);
  const [activeView, setActiveView] = createSignal<"spec" | "live">("spec");
  const [clientErrors, setClientErrors] = createSignal<ClientErrorRecord[]>([]);
  const [loadingClientErrors, setLoadingClientErrors] = createSignal(false);
  const [expandedErrId, setExpandedErrId] = createSignal<number | null>(null);

  const loadClientErrors = async () => {
    setLoadingClientErrors(true);
    try {
      const res = await ws.request("system/client-errors-list", { limit: 30 });
      if (res && res.status === "ok" && Array.isArray(res.errors)) {
        setClientErrors(res.errors);
      }
    } catch (_) {
    } finally {
      setLoadingClientErrors(false);
    }
  };

  const handleClearClientErrors = async () => {
    try {
      const res = await ws.request("system/client-errors-clear", {});
      if (res && res.status === "ok") {
        setClientErrors([]);
        setExpandedErrId(null);
      }
    } catch (_) {}
  };

  const onNewErr = (data: any) => {
    if (data && data.error) {
      setClientErrors((prev) => [data.error, ...prev].slice(0, 30));
    }
  };

  onMount(() => {
    void loadClientErrors();
    ws.on("system/client-error-logged", onNewErr);
  });

  onCleanup(() => {
    ws.off("system/client-error-logged", onNewErr);
  });

  const handleCopyLiveToml = () => {
    const settings = settingsSignal.value;
    if (settings) {
      let tomlStr = "";
      for (const [k, v] of Object.entries(settings)) {
        if (typeof v === "string") {
          tomlStr += `${k} = "${v}"\n`;
        } else {
          tomlStr += `${k} = ${v}\n`;
        }
      }
      void navigator.clipboard.writeText(tomlStr);
      setCopiedLive(true);
      setTimeout(() => setCopiedLive(false), 2000);
    }
  };

  const handleCopySpec = () => {
    void navigator.clipboard.writeText(CONFIG_TOML_SPEC);
    setCopiedSpec(true);
    setTimeout(() => setCopiedSpec(false), 2000);
  };

  const liveTomlPreview = createMemo(() => {
    const settings = settingsSignal.value;
    if (!settings) return "Loading config.toml...";
    return Object.entries(settings)
      .map(([k, v]) => `${k} = ${typeof v === "string" ? `"${v}"` : v}`)
      .join("\n");
  });

  const latencyClass = () => {
    const lat = latencySignal.value;
    if (lat === null) return "text-slate-500";
    if (lat < 50) return "text-emerald-400";
    if (lat < 150) return "text-amber-400";
    return "text-rose-400";
  };

  return (
    <div class="space-y-6">
      {/* Diagnostics & Latency Tester */}
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-5">
        <div class="flex items-start justify-between pb-4 border-b border-slate-800">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
              {Icons.wrench("w-5 h-5")}
            </div>
            <div>
              <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                System Telemetry &amp; Connectivity
              </h2>
              <p class="text-xs text-slate-400 mt-0.5">
                Test real-time IPC WebSocket roundtrip and verify backend engine readiness
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void triggerTest()}
            disabled={testRunningSignal.value}
            class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Show
              when={testRunningSignal.value}
              fallback={
                <>
                  <span>{Icons.zap("w-3.5 h-3.5")}</span>
                  <span>Run Diagnostic Test</span>
                </>
              }
            >
              <svg class="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="4"
                />
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span>Testing...</span>
            </Show>
          </button>
        </div>

        {/* Latency Metrics & System Details */}
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {/* Latency */}
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
            <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
              IPC Latency
            </span>
            <span class={`text-base font-bold font-mono ${latencyClass()}`}>
              {latencySignal.value !== null ? `${latencySignal.value} ms` : "—"}
            </span>
          </div>

          {/* Operating System */}
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
            <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
              Runtime OS / Arch
            </span>
            <span class="text-xs font-bold font-mono text-slate-200">
              {systemInfoSignal.value
                ? `${systemInfoSignal.value.os} / ${systemInfoSignal.value.arch}`
                : "—"}
            </span>
          </div>

          {/* CPU Cores */}
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
            <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
              Logical CPU Cores
            </span>
            <span class="text-xs font-bold font-mono text-indigo-400">
              {systemInfoSignal.value?.cpus || "—"} Cores
            </span>
          </div>

          {/* Goroutines */}
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
            <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
              Active Goroutines
            </span>
            <span class="text-xs font-bold font-mono text-emerald-400">
              {systemInfoSignal.value?.goroutines || "—"} workers
            </span>
          </div>
        </div>

        {/* Recent Diagnostic Runs */}
        <Show when={testLogsSignal.value.length > 0}>
          <div class="space-y-2 pt-2 border-t border-slate-800/60">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                Test History
              </span>
              <button
                type="button"
                onClick={clearTestLogs}
                class="text-[10px] text-slate-500 hover:text-slate-300 font-semibold cursor-pointer"
              >
                Clear History
              </button>
            </div>
            <div class="space-y-1.5 max-h-36 overflow-y-auto pr-1 scrollbar-thin">
              <For each={testLogsSignal.value.slice(0, 5)}>
                {(log) => (
                  <div class="flex items-center justify-between p-2 rounded-lg bg-slate-950 border border-slate-800/80 text-[11px] font-mono">
                    <div class="flex items-center gap-2">
                      <span
                        class={`w-2 h-2 rounded-full shrink-0 ${
                          log.status === "ok" ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                      />
                      <span class="text-slate-300">{log.message}</span>
                    </div>
                    <div class="flex items-center gap-2.5 text-slate-500 text-[10px]">
                      <span class="text-indigo-400 font-bold">{log.latency}ms</span>
                      <span>{log.timestamp}</span>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>
        </Show>
      </div>

      {/* Raw & Documented config.toml Viewer */}
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h3 class="text-sm font-bold text-white">
              Runtime Configuration Reference (config.toml)
            </h3>
            <p class="text-xs text-slate-400">
              Real-time disk state synchronized with backend runtime &amp; full spec documentation
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <div class="p-1 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-1 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setActiveView("spec")}
                class={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  activeView() === "spec"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Documented Spec
              </button>
              <button
                type="button"
                onClick={() => setActiveView("live")}
                class={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  activeView() === "live"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Live Values
              </button>
            </div>

            <Show
              when={activeView() === "spec"}
              fallback={
                <button
                  type="button"
                  onClick={handleCopyLiveToml}
                  class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{Icons.copy("w-3.5 h-3.5")}</span>
                  <span>{copiedLive() ? "Copied TOML" : "Copy Live TOML"}</span>
                </button>
              }
            >
              <button
                type="button"
                onClick={handleCopySpec}
                class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <span>{Icons.copy("w-3.5 h-3.5")}</span>
                <span>{copiedSpec() ? "Copied Spec" : "Copy Spec"}</span>
              </button>
            </Show>
          </div>
        </div>

        <Show
          when={activeView() === "spec"}
          fallback={
            <pre class="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-indigo-300 whitespace-pre-wrap break-all leading-relaxed select-all max-h-96 overflow-y-auto scrollbar-thin">
              {liveTomlPreview()}
            </pre>
          }
        >
          <pre class="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-all leading-relaxed select-all max-h-96 overflow-y-auto scrollbar-thin">
            {CONFIG_TOML_SPEC.trim()}
          </pre>
        </Show>
      </div>

      {/* Backend-Stored Frontend / ErrorBoundary Crash Log */}
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center shrink-0 text-rose-400">
              {Icons.alertTriangle("w-5 h-5")}
            </div>
            <div>
              <h2 class="text-base font-bold text-white tracking-tight">
                Stored Frontend UI Errors ({clientErrors().length})
              </h2>
              <p class="text-xs text-slate-400 mt-0.5">
                Errors caught by SolidJS Error Boundaries &amp; global handlers, stored in
                SQLite and <code>data/crashes/</code>
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadClientErrors()}
              disabled={loadingClientErrors()}
              class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {Icons.refresh("w-3.5 h-3.5")}
              <span>{loadingClientErrors() ? "Loading..." : "Refresh"}</span>
            </button>
            <Show when={clientErrors().length > 0}>
              <button
                type="button"
                onClick={() => void handleClearClientErrors()}
                class="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {Icons.trash("w-3.5 h-3.5")}
                <span>Clear All</span>
              </button>
            </Show>
          </div>
        </div>

        <Show
          when={clientErrors().length > 0}
          fallback={
            <div class="p-6 rounded-xl bg-slate-900/50 border border-slate-800/70 text-center text-xs text-slate-400">
              No frontend UI errors recorded. Any component or route crash will be automatically
              captured here.
            </div>
          }
        >
          <div class="space-y-2 max-h-80 overflow-y-auto scrollbar-thin pr-1">
            <For each={clientErrors()}>
              {(err) => {
                const isOpen = () => expandedErrId() === err.id;
                return (
                  <div class="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3 space-y-2">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0 space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                          <span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold">
                            #{err.id}
                          </span>
                          <span class="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                            {err.boundary}
                          </span>
                          <Show when={err.route}>
                            <span class="text-slate-400">{err.route}</span>
                          </Show>
                          <span class="text-slate-500">{err.created_at}</span>
                        </div>
                        <div class="text-xs font-mono text-rose-200 break-all">{err.message}</div>
                      </div>
                      <Show when={err.stack || err.component_stack}>
                        <button
                          type="button"
                          onClick={() => setExpandedErrId(isOpen() ? null : err.id)}
                          class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 shrink-0 cursor-pointer"
                        >
                          {isOpen() ? "Hide Stack" : "Stack"}
                        </button>
                      </Show>
                    </div>
                    <Show when={isOpen()}>
                      <pre class="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400 overflow-x-auto max-h-44 whitespace-pre-wrap break-all">
                        {err.stack || ""}
                        {err.component_stack ? `\n\nComponent Stack:\n${err.component_stack}` : ""}
                      </pre>
                    </Show>
                  </div>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}
