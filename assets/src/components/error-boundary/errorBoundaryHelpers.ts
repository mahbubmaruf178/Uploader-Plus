import { createEffect, createSignal } from "solid-js";
import { reportClientError } from "@/lib/errorReporter";

export interface ErrorFallbackProps {
  err: any;
  reset: () => void;
  resetKey?: any;
  name: string;
  route: string;
  variant: "page" | "panel" | "inline" | "silent";
  onReset?: () => void;
}

export function copyErrorDetails(name: string, route: string, err: any): void {
  const text = [
    `Boundary: ${name}`,
    `Route: ${route || window.location.pathname}`,
    `Error: ${err?.message || String(err)}`,
    err?.stack ? `\nStack:\n${err.stack}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  try {
    void navigator.clipboard.writeText(text);
  } catch (_) {}
}

function useResetKeyWatcher(props: ErrorFallbackProps): void {
  let prevResetKey = props.resetKey;
  createEffect(() => {
    const nextResetKey = props.resetKey;
    if (nextResetKey !== prevResetKey) {
      prevResetKey = nextResetKey;
      props.reset();
    }
  });
}

function useErrorReporterEffect(
  props: ErrorFallbackProps,
  setSaving: (v: boolean) => void,
  setSavedId: (v: number | string | null) => void
): void {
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
}

export function useErrorFallbackState(props: ErrorFallbackProps) {
  const [savedId, setSavedId] = createSignal<number | string | null>(null);
  const [saving, setSaving] = createSignal(true);
  const [showDetails, setShowDetails] = createSignal(false);

  useResetKeyWatcher(props);
  useErrorReporterEffect(props, setSaving, setSavedId);

  const handleRetry = () => {
    if (typeof props.onReset === "function") {
      try {
        props.onReset();
      } catch (_) {}
    }
    props.reset();
  };

  return {
    savedId,
    saving,
    showDetails,
    toggleDetails: () => setShowDetails((v) => !v),
    handleRetry,
    handleCopy: () => copyErrorDetails(props.name, props.route, props.err),
    errMsg: () => props.err?.message || String(props.err || "An unexpected UI error occurred."),
    stack: () => props.err?.stack || "",
  };
}

export type ErrorFallbackState = ReturnType<typeof useErrorFallbackState>;
