import type { JSX } from "solid-js";
import { TelegramAuthorizedStep } from "./telegram/TelegramAuthorizedStep";
import { TelegramCodeVerifyStep } from "./telegram/TelegramCodeVerifyStep";
import { TelegramSectionHeader } from "./telegram/TelegramSectionHeader";
import { TelegramSendCodeStep } from "./telegram/TelegramSendCodeStep";
import { TelegramTwoFactorStep } from "./telegram/TelegramTwoFactorStep";

export function TelegramAuthSection(): JSX.Element {
  return (
    <div class="p-3.5 rounded-xl bg-slate-900/90 border border-sky-500/25 space-y-3">
      <TelegramSectionHeader />
      <TelegramSendCodeStep />
      <TelegramCodeVerifyStep />
      <TelegramTwoFactorStep />
      <TelegramAuthorizedStep />
    </div>
  );
}
