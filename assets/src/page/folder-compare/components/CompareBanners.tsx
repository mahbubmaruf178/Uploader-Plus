import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { ActiveTransferBanner, ToastMessage } from "../types";

interface CompareBannersProps {
  toast: ToastMessage | null;
  banner: ActiveTransferBanner | null;
  onDismissToast: () => void;
  onCancelBanner: () => void;
}

export function CompareBanners(props: CompareBannersProps): JSX.Element {
  return (
    <>
      <Show when={props.toast}>
        {(t) => (
          <div
            class={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
              t().kind === "error"
                ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                : t().kind === "info"
                  ? "bg-sky-500/10 border-sky-500/30 text-sky-300"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
            }`}
          >
            <span>{t().text}</span>
            <button
              type="button"
              onClick={() => props.onDismissToast()}
              class="opacity-70 hover:opacity-100 cursor-pointer"
            >
              {Icons.close("w-3.5 h-3.5")}
            </button>
          </div>
        )}
      </Show>

      <Show when={props.banner}>
        {(b) => (
          <div class="p-3.5 rounded-2xl bg-indigo-950/50 border border-indigo-500/35 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-bold text-indigo-200 truncate">{b().label}</div>
                <div class="text-[11px] font-mono text-indigo-300/80 truncate">{b().detail}</div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span class="text-xs font-mono font-bold text-white">
                  {Math.round(b().percent)}%
                </span>
                <button
                  type="button"
                  onClick={() => props.onCancelBanner()}
                  class="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-[11px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                class="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
                style={{ width: `${Math.min(100, Math.max(4, b().percent))}%` }}
              />
            </div>
          </div>
        )}
      </Show>
    </>
  );
}
