import type { JSX } from "solid-js";
import { useSecuritySettings } from "./security/useSecuritySettings";
import {
  AccountSummaryStrip,
  EnvManagedBanner,
  SecurityFeedbackBanner,
  SecurityHeader,
} from "./security/SecurityHeader";
import { CredentialsForm } from "./security/CredentialsForm";

export default function SecuritySettings(): JSX.Element {
  const ctrl = useSecuritySettings();

  return (
    <div class="space-y-6">
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
        <SecurityHeader />
        <AccountSummaryStrip ctrl={ctrl} />
        <EnvManagedBanner visible={ctrl.isEnvManaged()} />
        <SecurityFeedbackBanner
          feedback={ctrl.feedback()}
          onDismiss={() => ctrl.setFeedback(null)}
        />
        <CredentialsForm ctrl={ctrl} />
      </div>
    </div>
  );
}
