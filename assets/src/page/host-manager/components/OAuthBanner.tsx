import { Match, Show, Switch, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { oauthFlowSignal, modalOpenSignal, stopProviderOAuth } from "../signals";

export function OAuthBanner(): JSX.Element {
  const flow = () => oauthFlowSignal.value;

  const provLabel = () => {
    const p = flow().provider;
    return p === "onedrive"
      ? "Microsoft OneDrive"
      : p === "dropbox"
      ? "Dropbox"
      : p === "pcloud"
      ? "pCloud"
      : "Google Drive";
  };

  const defaultLocalUrl = () =>
    flow().provider === "google_drive" ? "http://127.0.0.1:53682/" : "http://localhost:53682/";

  return (
    <Show when={!modalOpenSignal.value && flow().status !== "idle"}>
      <Switch>
        <Match when={flow().status === "pending"}>
          <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between gap-3 shadow-lg animate-fadeIn">
            <div class="flex items-center gap-2.5">
              <span class="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping shrink-0" />
              <span>
                Listening for <strong>{provLabel()}</strong> OAuth authorization on
                <a
                  href={flow().localUrl || defaultLocalUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="underline ml-1 font-mono text-emerald-200"
                >
                  {flow().localUrl || defaultLocalUrl()}
                </a>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void stopProviderOAuth(flow().provider)}
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold border border-slate-700"
            >
              Cancel
            </button>
          </div>
        </Match>

        <Match when={flow().status === "completed"}>
          <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between gap-3 shadow-lg animate-fadeIn">
            <div class="flex items-center gap-2">
              <span class="inline-flex text-emerald-400">{Icons.checkCircle("w-4 h-4")}</span>
              <span>
                <strong>{provLabel()}</strong> token captured successfully
                {flow().userEmail ? ` for ${flow().userEmail}` : ""}!
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                oauthFlowSignal.value = { ...flow(), status: "idle" };
              }}
              class="text-slate-400 hover:text-slate-200 text-xs p-1 cursor-pointer"
            >
              {Icons.close("w-3.5 h-3.5")}
            </button>
          </div>
        </Match>

        <Match when={flow().status === "error"}>
          <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-3 shadow-lg animate-fadeIn">
            <div class="flex items-center gap-2">
              <span class="inline-flex text-rose-400">{Icons.alertTriangle("w-4 h-4")}</span>
              <span>
                <strong>{provLabel()}</strong> OAuth error:{" "}
                {flow().error || "Authorization failed"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                oauthFlowSignal.value = { ...flow(), status: "idle", error: "" };
              }}
              class="text-slate-400 hover:text-slate-200 text-xs p-1 cursor-pointer"
            >
              {Icons.close("w-3.5 h-3.5")}
            </button>
          </div>
        </Match>
      </Switch>
    </Show>
  );
}
