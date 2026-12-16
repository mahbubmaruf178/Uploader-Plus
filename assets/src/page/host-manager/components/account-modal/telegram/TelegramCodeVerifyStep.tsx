import { Show, type JSX } from "solid-js";
import { handleTelegramVerifyCode, telegramAuthSignal, updateTelegramAuth } from "../../../signals";
import { TelegramPromptRow } from "./TelegramPromptRow";

export function TelegramCodeVerifyStep(): JSX.Element {
  const tg = () => telegramAuthSignal.value;
  const visible = () => tg().stage === "code_sent" || (tg().stage === "verifying" && !tg().password);

  return (
    <Show when={visible()}>
      <div class="space-y-2 pt-1 border-t border-slate-800/80">
        <div class="text-[11px] text-sky-300">
          Code sent via <span class="font-semibold">{tg().deliveryType || "Telegram"}</span>. Enter
          the 5-digit login code:
        </div>
        <TelegramPromptRow
          type="text"
          placeholder="e.g. 12345"
          value={tg().code}
          inputClass="font-mono tracking-widest"
          verifying={tg().stage === "verifying"}
          submitLabel="Verify Code"
          verifyingLabel="Verifying..."
          onInput={(code) => updateTelegramAuth({ code })}
          onSubmit={() => void handleTelegramVerifyCode()}
        />
      </div>
    </Show>
  );
}
