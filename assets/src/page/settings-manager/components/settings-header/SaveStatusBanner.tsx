import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { saveStatusSignal } from "../../signals";

function bannerTone(type: string) {
  return type === "success"
    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
    : "bg-rose-500/10 border-rose-500/25 text-rose-300";
}

export function SaveStatusBanner(): JSX.Element {
  return (
    <Show when={saveStatusSignal.value}>
      {(status) => (
        <div class={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-semibold animate-fadeIn ${bannerTone(status().type)}`}>
          <div class="flex items-center gap-2">
            <span>
              {status().type === "success"
                ? Icons.check("w-4 h-4 text-emerald-400")
                : Icons.alert("w-4 h-4 text-rose-400")}
            </span>
            <span>{status().message}</span>
          </div>
          <button
            type="button"
            onClick={() => { saveStatusSignal.value = null; }}
            class="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            {Icons.close("w-3.5 h-3.5")}
          </button>
        </div>
      )}
    </Show>
  );
}
