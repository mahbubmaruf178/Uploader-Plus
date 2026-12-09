import { Show, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AM_STYLES } from "./helpers";
import AutoMotionHeader from "./components/AutoMotionHeader";
import TargetsCard from "./components/TargetsCard";
import { initWebSocketListeners, toastSignal } from "./signals";

export default function AutoMotionManagerPage(): JSX.Element {
  let cleanup: (() => void) | undefined;

  onMount(() => {
    cleanup = initWebSocketListeners();
  });

  onCleanup(() => {
    cleanup?.();
  });

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-5 sm:space-y-6">
      <style>{AM_STYLES}</style>

      {/* Toast Alert */}
      <Show when={toastSignal.value}>
        {(toast) => (
          <div
            class={`am-toast ${
              toast().type === "error" ? "am-toast-error" : "am-toast-success"
            }`}
          >
            <span class="inline-flex items-center">
              {toast().type === "error"
                ? Icons.alertTriangle("w-4 h-4")
                : Icons.checkCircle("w-4 h-4")}
            </span>
            <span>{toast().message}</span>
          </div>
        )}
      </Show>

      {/* Page Header */}
      <AutoMotionHeader />

      {/* Target Host Rules Configuration Card */}
      <ErrorBoundary name="AutoMotionTargetsCard" variant="inline">
        <TargetsCard />
      </ErrorBoundary>
    </div>
  );
}

export { AutoMotionManagerPage as AutoMotionManager };
