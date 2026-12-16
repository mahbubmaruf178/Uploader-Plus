import { Show, type JSX } from "solid-js";
import { importModalOpenSignal } from "../signals";
import { ImportModalDialog } from "./import-modal/ImportModalDialog";

export function ImportModal(): JSX.Element {
  return (
    <Show when={importModalOpenSignal.value}>
      <ImportModalDialog />
    </Show>
  );
}
