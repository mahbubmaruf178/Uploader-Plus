import { Show, type JSX } from "solid-js";
import { handleTelegramVerify2FA, telegramAuthSignal, updateTelegramAuth } from "../../../signals";
import { TelegramPromptRow } from "./TelegramPromptRow";

export function TelegramTwoFactorStep(): JSX.Element {
  const tg = () => telegramAuthSignal.value;
  const visible = () => tg().stage === "2fa_required" || (tg().stage === "verifying" && !!tg().password);

  return (
    <Show when={visible()}>
      <div class="space-y-2 pt-1 border-t border-slate-800/80">
        <div class="text-[11px] text-amber-300">
          Two-Step Verification (2FA) is enabled on this Telegram account.
          <Show when={tg().passwordHint}>
            <span class="text-slate-400"> Hint: </span>
            <span class="font-mono text-amber-200">{tg().passwordHint}</span>
          </Show>
        </div>
        <TelegramPromptRow
          type="password"
          placeholder="Enter Telegram Cloud Password"
          value={tg().password}
          inputClass=""
          verifying={tg().stage === "verifying"}
          submitLabel="Verify 2FA"
          verifyingLabel="Checking..."
          onInput={(password) => updateTelegramAuth({ password })}
          onSubmit={() => void handleTelegramVerify2FA()}
        />
      </div>
    </Show>
  );
}
