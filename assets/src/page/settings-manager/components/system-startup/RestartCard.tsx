import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { showConfirm } from "@/lib/dialog";
import {
  crashGuardActiveSignal,
  isDirtySignal,
  recoveredFromCrashSignal,
  restartApplication,
  restartRequiredSignal,
  restartingAppSignal,
} from "../../signals";

export function RestartCard(): JSX.Element {
  const handleRestartClick = async () => {
    const ok = await showConfirm({
      title: "Restart Uploader Plus",
      message:
        "Restart the application now? Pending engine settings will take effect and active tasks will resume.",
      confirmText: "Restart Now",
      variant: "warning",
    });
    if (ok) {
      void restartApplication({
        saveFirst: isDirtySignal.value,
        reason: "User triggered restart from System & Startup",
      });
    }
  };

  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
            {Icons.shield("w-5 h-5")}
          </div>
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                Crash Auto-Recovery &amp; App Restart
              </h2>
              <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                {crashGuardActiveSignal.value ? "Watchdog Active" : "Panic Guard Active"}
              </span>
            </div>
            <p class="text-xs text-slate-400 mt-0.5">
              Recoverable runtime panics stay isolated inside the app; if a fatal crash occurs,
              the watchdog automatically relaunches Uploader Plus.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={restartingAppSignal.value}
          onClick={() => void handleRestartClick()}
          class={`px-4 py-2 rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50 ${
            restartRequiredSignal.value
              ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
              : "bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
          }`}
        >
          <span class={restartingAppSignal.value ? "animate-spin inline-flex" : "inline-flex"}>
            {Icons.refresh("w-3.5 h-3.5")}
          </span>
          <span>{restartingAppSignal.value ? "Restarting..." : "Restart Application"}</span>
        </button>
      </div>

      <Show when={recoveredFromCrashSignal.value}>
        <div class="rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border bg-amber-500/10 border-amber-500/30 text-amber-200">
          {Icons.alert("w-4 h-4 shrink-0 text-amber-400")}
          <span>
            This session was automatically recovered after a previous unexpected crash. Check{" "}
            <code class="font-mono">data/crashes/</code> or Notifications for details.
          </span>
        </div>
      </Show>
    </div>
  );
}
