import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { telegramAuthSignal } from "../../../signals";

function TelegramIntroBanner(): JSX.Element {
  return (
    <div class="flex items-start justify-between gap-2">
      <div class="flex items-center gap-2">
        <span class="text-sky-400 flex items-center">{Icons.telegram("w-4 h-4")}</span>
        <div>
          <h4 class="text-xs font-bold text-slate-100">Telegram MTProto Sign-In</h4>
          <p class="text-[11px] text-slate-400">
            Create an app at{" "}
            <a href="https://my.telegram.org/apps" target="_blank" rel="noopener noreferrer" class="text-sky-400 hover:underline font-medium">
              my.telegram.org
            </a>
            , enter API ID, API Hash &amp; Phone above, then sign in below.
          </p>
        </div>
      </div>
    </div>
  );
}

export function TelegramSectionHeader(): JSX.Element {
  const tg = () => telegramAuthSignal.value;
  return (
    <>
      <TelegramIntroBanner />
      <Show when={tg().checkingStatus}>
        <div class="text-[11px] text-slate-400">Checking saved Telegram session...</div>
      </Show>
      <Show when={tg().error}>
        <div class="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 leading-relaxed break-words">
          {tg().error}
        </div>
      </Show>
    </>
  );
}
