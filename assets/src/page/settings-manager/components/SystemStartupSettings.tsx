import type { JSX } from "solid-js";
import { useSystemStartup } from "./system-startup/useSystemStartup";
import { StartupToggleCard } from "./system-startup/StartupToggleCard";
import { SoftwareUpdateCard } from "./system-startup/SoftwareUpdateCard";
import { RestartCard } from "./system-startup/RestartCard";

export default function SystemStartupSettings(): JSX.Element {
  const ctrl = useSystemStartup();

  return (
    <div class="space-y-6">
      <StartupToggleCard ctrl={ctrl} />
      <SoftwareUpdateCard ctrl={ctrl} />
      <RestartCard />
    </div>
  );
}
