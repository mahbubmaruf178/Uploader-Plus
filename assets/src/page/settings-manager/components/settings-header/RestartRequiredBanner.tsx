import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  isDirtySignal,
  restartApplication,
  restartRequiredSignal,
  restartingAppSignal,
} from "../../signals";

export function RestartRequiredBanner(): JSX.Element {
  return (
    <Show when={restartRequiredSignal.value}>
      <div class="p-3.5 rounded-2xl border bg-amber-500/10 border-amber-500/30 text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold animate-fadeIn">
        <div class="flex items-center gap-2.5">
          <span class="text-amber-400 shrink-0">{Icons.alert("w-4 h-4")}</span>
          <span>
            Engine or server settings were modified — restart Uploader Plus to apply changes.
          </span>
        </div>
        <button
          type="button"
          disabled={restartingAppSignal.value}
          onClick={() =>
            void restartApplication({
              saveFirst: isDirtySignal.value,
              reason: "Applying pending engine/server configuration changes",
            })
          }
          class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
        >
          {Icons.refresh("w-3.5 h-3.5")}
          <span>{isDirtySignal.value ? "Save & Restart Now" : "Restart Now"}</span>
        </button>
      </div>
    </Show>
  );
}
