import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { toastSignal } from "../signals";

function toastToneClass(type: string): string {
  if (type === "error") return "bg-rose-950/90 text-rose-200 border-rose-800";
  if (type === "info") return "bg-sky-950/90 text-sky-200 border-sky-800";
  return "bg-emerald-950/90 text-emerald-200 border-emerald-800";
}

function toastIcon(type: string): JSX.Element {
  if (type === "error") return Icons.alertTriangle("w-4 h-4");
  if (type === "info") return Icons.info("w-4 h-4");
  return Icons.checkCircle("w-4 h-4");
}

export function ToastBanner(): JSX.Element {
  return (
    <Show when={toastSignal.value}>
      {(toast) => (
        <div class="fixed top-4 right-4 z-50 animate-bounce">
          <div class={`px-4 py-2.5 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2 ${toastToneClass(toast().type)}`}>
            <span>{toastIcon(toast().type)}</span>
            <span>{toast().message}</span>
          </div>
        </div>
      )}
    </Show>
  );
}
