import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { handleTelegramSendCode, telegramAuthSignal } from "../../../signals";

export function TelegramSendCodeStep(): JSX.Element {
  const tg = () => telegramAuthSignal.value;
  const visible = () => tg().stage === "idle" || tg().stage === "sending" || tg().stage === "error";

  return (
    <Show when={visible()}>
      <div class="flex items-center gap-2">
        <button
          type="button"
          disabled={tg().stage === "sending"}
          onClick={() => void handleTelegramSendCode()}
          class="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold transition-colors flex items-center gap-1.5"
        >
          <span>{Icons.telegram("w-3.5 h-3.5")}</span>
          <span>{tg().stage === "sending" ? "Sending Code..." : "Send Verification Code"}</span>
        </button>
      </div>
    </Show>
  );
}
