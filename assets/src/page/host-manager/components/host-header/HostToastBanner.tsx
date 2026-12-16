import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { toastSignal } from "../../signals";

function toastTone(type: string) {
  return type === "error"
    ? "bg-rose-500/10 border-rose-500/20 text-rose-300"
    : "bg-emerald-500/10 border-emerald-500/20 text-emerald-300";
}

export function HostToastBanner(): JSX.Element {
  return (
    <Show when={toastSignal.value}>
      {(toast) => (
        <div class={`p-4 rounded-xl border flex items-center justify-between shadow-lg transition-all animate-fadeIn ${toastTone(toast().type)}`}>
          <div class="flex items-center gap-3 text-xs font-semibold">
            <span class="inline-flex">
              {toast().type === "error" ? Icons.alertTriangle("w-4 h-4") : Icons.checkCircle("w-4 h-4")}
            </span>
            <span>{toast().message}</span>
          </div>
          <button
            onClick={() => { toastSignal.value = null; }}
            class="opacity-60 hover:opacity-100 text-xs p-1 cursor-pointer"
          >
            {Icons.close("w-3.5 h-3.5")}
          </button>
        </div>
      )}
    </Show>
  );
}
