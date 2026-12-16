import type { JSX } from "solid-js";
import { HeaderActionButtons } from "./settings-header/HeaderActionButtons";
import { HeaderTitle } from "./settings-header/HeaderTitle";
import { RestartRequiredBanner } from "./settings-header/RestartRequiredBanner";
import { SaveStatusBanner } from "./settings-header/SaveStatusBanner";

export default function SettingsHeader(): JSX.Element {
  return (
    <div class="space-y-4">
      <div class="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800 gap-3 sm:gap-4">
        <HeaderTitle />
        <HeaderActionButtons />
      </div>
      <RestartRequiredBanner />
      <SaveStatusBanner />
    </div>
  );
}
