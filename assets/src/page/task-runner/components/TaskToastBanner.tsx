import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { TaskToast } from "../types";

interface TaskToastBannerProps {
  toast: TaskToast | null;
  onDismiss: () => void;
}

export function TaskToastBanner(props: TaskToastBannerProps): JSX.Element {
  return (
    <Show when={props.toast}>
      {(t) => (
        <div
          class={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl text-xs font-semibold border shadow-2xl backdrop-blur-md flex items-center gap-2.5 animate-slideUp ${
            t().type === "ok"
              ? "bg-emerald-950/95 border-emerald-500/40 text-emerald-200"
              : "bg-rose-950/95 border-rose-500/40 text-rose-200"
          }`}
        >
          <span class="inline-flex shrink-0">
            {t().type === "ok"
              ? Icons.checkCircle("w-4 h-4 text-emerald-400")
              : Icons.alertTriangle("w-4 h-4 text-rose-400")}
          </span>
          <span class="flex-1">{t().text}</span>
          <button
            type="button"
            onClick={() => props.onDismiss()}
            class="p-0.5 rounded hover:bg-white/10 text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            {Icons.close("w-3.5 h-3.5")}
          </button>
        </div>
      )}
    </Show>
  );
}
