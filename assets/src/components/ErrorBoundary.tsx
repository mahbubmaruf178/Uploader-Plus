import { ErrorBoundary as SolidErrorBoundary, Show, createEffect, createSignal, type JSX } from "solid-js";
import { Icons } from "./Icons";
import { reportClientError } from "@/lib/errorReporter";

export interface ErrorBoundaryProps {
  name?: string;
  route?: string;
  resetKey?: any;
  variant?: "page" | "panel" | "inline" | "silent";
  onReset?: () => void;
  children?: JSX.Element;
}

function ErrorFallback(props: {
  err: any;
  reset: () => void;
  resetKey?: any;
  name: string;
  route: string;
  variant: "page" | "panel" | "inline" | "silent";
  onReset?: () => void;
}) {
  const [savedId, setSavedId] = createSignal<number | string | null>(null);
  const [saving, setSaving] = createSignal(true);
  const [showDetails, setShowDetails] = createSignal(false);

  let prevResetKey = props.resetKey;
  createEffect(() => {
    const nextResetKey = props.resetKey;
    if (nextResetKey !== prevResetKey) {
      prevResetKey = nextResetKey;
      props.reset();
    }
  });

  createEffect(() => {
    const err = props.err;
    console.error(`[ErrorBoundary:${props.name}]`, err);
    setSaving(true);
    setSavedId(null);
    void reportClientError({
      boundary: props.name,
      error: err,
      route: props.route,
    }).then((res) => {
      setSaving(false);
      setSavedId(res?.ok ? res.id || "logged" : null);
    });
  });

  const handleRetry = () => {
    if (typeof props.onReset === "function") {
      try {
        props.onReset();
      } catch (_) {}
    }
    props.reset();
  };

  const handleCopy = () => {
    const err = props.err;
    const text = [
      `Boundary: ${props.name}`,
      `Route: ${props.route || window.location.pathname}`,
      `Error: ${err?.message || String(err)}`,
      err?.stack ? `\nStack:\n${err.stack}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      void navigator.clipboard.writeText(text);
    } catch (_) {}
  };

  const errMsg = () => props.err?.message || String(props.err || "An unexpected UI error occurred.");
  const stack = () => props.err?.stack || "";

  if (props.variant === "silent") return null;

  if (props.variant === "inline") {
    return (
      <div class="p-3 rounded-xl bg-rose-950/35 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-rose-400 shrink-0">{Icons.alertTriangle("w-4 h-4")}</span>
          <div class="min-w-0">
            <div class="font-semibold text-rose-200 truncate">{props.name} encountered an error</div>
            <div class="text-[11px] text-rose-300/80 font-mono truncate">{errMsg()}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRetry}
          class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div
      class={
        props.variant === "page"
          ? "min-h-[60vh] flex items-center justify-center p-4 sm:p-8"
          : "p-4 sm:p-6 flex items-center justify-center"
      }
    >
      <div class="w-full max-w-2xl rounded-2xl bg-[#0D1424] border border-rose-500/30 shadow-2xl overflow-hidden">
        <div class="p-5 sm:p-6 border-b border-slate-800/80 bg-rose-950/20 flex items-start gap-4">
          <div class="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
            {Icons.alertTriangle("w-5 h-5")}
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-base sm:text-lg font-bold text-white">Component Render Error</h2>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                {props.name}
              </span>
            </div>
            <p class="text-xs sm:text-sm text-slate-300 mt-1 break-words">{errMsg()}</p>
            <div class="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
              <Show
                when={saving()}
                fallback={
                  <Show
                    when={savedId()}
                    fallback={<span class="text-slate-400">Logged locally in browser console</span>}
                  >
                    <span class="inline-flex items-center gap-1 text-emerald-400 font-medium">
                      {Icons.checkCircle("w-3.5 h-3.5")} Report saved to Diagnostics (#{savedId()})
                    </span>
                  </Show>
                }
              >
                <span class="text-amber-300 font-mono">Saving error report...</span>
              </Show>
            </div>
          </div>
        </div>

        <div class="p-5 sm:p-6 space-y-4">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRetry}
              class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {Icons.refresh("w-3.5 h-3.5")} Retry View
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Reload App
            </button>
            <button
              type="button"
              onClick={handleCopy}
              class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {Icons.copy("w-3.5 h-3.5")} Copy Details
            </button>
            <Show when={stack()}>
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                class="px-3 py-2 rounded-xl text-xs font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer ml-auto"
              >
                {showDetails() ? "Hide Stack Trace" : "Show Stack Trace"}
              </button>
            </Show>
          </div>

          <Show when={showDetails() && stack()}>
            <pre class="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-rose-200/90 overflow-x-auto max-h-60 whitespace-pre-wrap break-all select-text">
              {stack()}
            </pre>
          </Show>
        </div>
      </div>
    </div>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps): JSX.Element {
  return (
    <SolidErrorBoundary
      fallback={(err, reset) => (
        <ErrorFallback
          err={err}
          reset={reset}
          resetKey={props.resetKey}
          name={props.name || "Component"}
          route={props.route || ""}
          variant={props.variant || "panel"}
          onReset={props.onReset}
        />
      )}
    >
      {props.children}
    </SolidErrorBoundary>
  );
}

export default ErrorBoundary;
