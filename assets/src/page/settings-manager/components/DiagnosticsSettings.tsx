import type { JSX } from "solid-js";
import { useDiagnostics } from "./diagnostics/useDiagnostics";
import { TelemetryCard } from "./diagnostics/TelemetryCard";
import { TomlConfigCard } from "./diagnostics/TomlConfigCard";
import { ClientErrorsCard } from "./diagnostics/ClientErrorsCard";

export default function DiagnosticsSettings(): JSX.Element {
  const ctrl = useDiagnostics();

  return (
    <div class="space-y-6">
      <TelemetryCard latencyClass={ctrl.latencyClass()} />
      <TomlConfigCard ctrl={ctrl} />
      <ClientErrorsCard ctrl={ctrl} />
    </div>
  );
}
