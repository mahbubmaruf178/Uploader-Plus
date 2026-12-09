import { For, Show, type JSX } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import {
  toastsSignal,
  dismissToast,
  clearAllToasts,
} from "../signals";
import { parseFriendlyNotification, getLevelMeta, formatLogTime } from "../helpers";

export function ToastContainer(): JSX.Element {
  const navigate = useNavigate();
  const toasts = () => toastsSignal.value;

  return (
    <Show when={toasts().length > 0}>
      <div
        class="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm sm:max-w-md w-full px-3 sm:px-0 pointer-events-none"
        aria-live="polite"
      >
        {/* Header bar when multiple toasts are visible */}
        <Show when={toasts().length > 1}>
          <div class="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-slate-800 text-[11px] font-semibold text-slate-300 pointer-events-auto shadow-lg animate-fadeIn">
            <span>Active Notifications ({toasts().length})</span>
            <button
              type="button"
              onClick={clearAllToasts}
              class="text-indigo-400 hover:text-indigo-300 font-bold cursor-pointer"
            >
              Clear All
            </button>
          </div>
        </Show>

        {/* Toast Cards Stack */}
        <For each={toasts()}>
          {(toast) => {
            const friendly = parseFriendlyNotification(toast);
            const meta = getLevelMeta(toast.severity || toast.level);
            const timeStr = formatLogTime(toast.timestamp);
            const iconFn = friendly?.icon || meta.icon;

            return (
              <div
                class="pointer-events-auto rounded-2xl border shadow-2xl p-3.5 backdrop-blur-md transition-colors flex items-start gap-3 bg-[#0D1424]/95 border-slate-700/80 hover:border-slate-600 shadow-indigo-500/5 animate-slideUp"
                role="alert"
              >
                {/* Severity Indicator & Icon */}
                <div
                  class={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm border ${
                    friendly?.iconBg || "bg-black/30 border-white/10"
                  }`}
                >
                  {iconFn("w-4 h-4")}
                </div>

                {/* Content Area */}
                <div
                  class="flex-1 min-w-0 cursor-pointer"
                  onClick={() => {
                    navigate("/notifications");
                    dismissToast(toast.id);
                  }}
                  title="Click to view notifications page"
                >
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <span
                      class={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase tracking-wider ${
                        friendly?.badgeClass || meta.badge
                      }`}
                    >
                      {friendly?.badgeLabel || meta.label}
                    </span>
                    <span class="text-[10px] text-slate-500 font-mono shrink-0">{timeStr}</span>
                  </div>

                  {/* Friendly Headline */}
                  <h5 class="text-xs font-bold text-white tracking-tight truncate mb-0.5">
                    {friendly?.title || toast.message}
                  </h5>

                  {/* Friendly Message Description */}
                  <p class="text-[11px] text-slate-300 font-normal leading-relaxed line-clamp-2 break-words">
                    {friendly?.description || toast.message}
                  </p>
                </div>

                {/* Dismiss Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissToast(toast.id);
                  }}
                  class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                  title="Dismiss notification"
                >
                  {Icons.close("w-3.5 h-3.5")}
                </button>
              </div>
            );
          }}
        </For>
      </div>
    </Show>
  );
}

export default ToastContainer;
