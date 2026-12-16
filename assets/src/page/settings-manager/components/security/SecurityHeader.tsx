import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { authRequiredSignal, logout } from "@/lib/auth";
import type { SettingsFeedback } from "../../signals";
import { getStorageBadgeLabel } from "./passwordStrength";
import type { SecurityController } from "./useSecuritySettings";

function ProtectedBadge(): JSX.Element {
  return (
    <span
      class={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider shrink-0 inline-flex items-center gap-1.5 ${
        authRequiredSignal.value
          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/25"
          : "bg-amber-500/10 text-amber-400 border border-amber-500/25"
      }`}
    >
      {authRequiredSignal.value ? Icons.lock("w-3 h-3") : Icons.unlock("w-3 h-3")}
      <span>{authRequiredSignal.value ? "Protected" : "Open Access"}</span>
    </span>
  );
}

export function SecurityHeader(): JSX.Element {
  return (
    <div class="flex items-start justify-between pb-4 border-b border-slate-800 gap-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
          {Icons.lock("w-5 h-5")}
        </div>
        <div>
          <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
            Security &amp; Account Credentials
          </h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Credentials are hashed one-way with{" "}
            <span class="font-mono text-indigo-300">bcrypt</span> inside your local gitignored
            SQLite database (<span class="font-mono text-slate-300">data/</span>) — never stored in
            Git.
          </p>
        </div>
      </div>
      <ProtectedBadge />
    </div>
  );
}

function SessionSummaryTile(): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5 flex items-center justify-between gap-2">
      <div>
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
          Active Session
        </span>
        <Show
          when={authRequiredSignal.value}
          fallback={<span class="font-semibold text-amber-400 text-xs">Open Access (No Lock Enabled)</span>}
        >
          <span class="font-semibold text-emerald-400 text-xs">Authenticated</span>
        </Show>
      </div>
      <Show when={authRequiredSignal.value}>
        <button
          type="button"
          onClick={() => void logout()}
          class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/15 border border-slate-700 hover:border-rose-500/30 text-slate-300 hover:text-rose-300 text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1.5"
          title="Lock console and sign out"
        >
          {Icons.lock("w-3 h-3")}
          <span>Lock</span>
        </button>
      </Show>
    </div>
  );
}

export function AccountSummaryStrip(props: { ctrl: SecurityController }): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5">
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
          Active Username
        </span>
        <span class="font-mono font-bold text-white text-sm">{props.ctrl.currentUsername()}</span>
      </div>
      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5">
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
          Password Storage
        </span>
        <span
          class={`font-mono font-semibold text-xs ${
            props.ctrl.isEnvManaged() ? "text-amber-300" : "text-emerald-400"
          }`}
        >
          {getStorageBadgeLabel()}
        </span>
      </div>
      <SessionSummaryTile />
    </div>
  );
}

export function EnvManagedBanner(props: { visible: boolean }): JSX.Element {
  return (
    <Show when={props.visible}>
      <div class="p-3.5 rounded-2xl border bg-amber-500/10 border-amber-500/25 text-amber-200 text-xs flex items-start gap-2.5">
        <span class="shrink-0 mt-0.5">{Icons.alert("w-4 h-4 text-amber-400")}</span>
        <div class="space-y-1">
          <span class="font-bold block">Managed by Environment Variables</span>
          <p class="text-[11px] text-amber-200/80 leading-relaxed">
            <code class="px-1 py-0.5 rounded bg-black/30 font-mono">UP_AUTH_USERNAME</code> /{" "}
            <code class="px-1 py-0.5 rounded bg-black/30 font-mono">UP_AUTH_PASSWORD</code> are set
            in the server environment and override database credentials. Unset those variables to
            manage credentials from this page.
          </p>
        </div>
      </div>
    </Show>
  );
}

function FeedbackContent(props: { fb: SettingsFeedback; onDismiss: () => void }): JSX.Element {
  const isOk = () => props.fb.type === "success";
  const tone = () =>
    isOk()
      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
      : "bg-rose-500/10 border-rose-500/25 text-rose-300";
  return (
    <div class={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold animate-fadeIn ${tone()}`}>
      <div class="flex items-center gap-2">
        <span class="shrink-0">
          {isOk() ? Icons.checkCircle("w-4 h-4 text-emerald-400") : Icons.alert("w-4 h-4 text-rose-400")}
        </span>
        <span>{props.fb.message}</span>
      </div>
      <button
        type="button"
        onClick={() => props.onDismiss()}
        class="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        {Icons.close("w-3.5 h-3.5")}
      </button>
    </div>
  );
}

export function SecurityFeedbackBanner(props: {
  feedback: SettingsFeedback | null;
  onDismiss: () => void;
}): JSX.Element {
  return (
    <Show when={props.feedback}>
      {(fb) => <FeedbackContent fb={fb()} onDismiss={props.onDismiss} />}
    </Show>
  );
}
