import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { activeTabSignal } from "../../signals";

export function SecurityShortcutCard(props: { username: string }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
          {Icons.lock("w-4 h-4")}
        </div>
        <div>
          <span class="font-bold text-slate-200 block">Web Console Access Credentials</span>
          <p class="text-[11px] text-slate-400 leading-relaxed">
            Signed in as <span class="font-mono text-indigo-300">{props.username || "admin"}</span>.
            Change your username or password securely in the Security &amp; Account tab.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => { activeTabSignal.value = "SECURITY"; }}
        class="px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/35 text-indigo-300 text-xs font-bold transition-all shrink-0 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
      >
        <span>Manage Credentials</span>
        {Icons.chevronRight("w-3.5 h-3.5")}
      </button>
    </div>
  );
}
