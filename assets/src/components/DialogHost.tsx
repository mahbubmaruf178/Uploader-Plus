import { Show, type JSX } from "solid-js";
import { activeDialogSignal } from "@/lib/dialog";
import { useDialogState } from "./dialog/dialogHelpers";
import { DialogCard } from "./dialog/DialogCard";

export function DialogHost(): JSX.Element {
  const state = useDialogState();

  return (
    <Show when={activeDialogSignal.value}>
      {(dialog) => <DialogCard dialog={dialog()} state={state} />}
    </Show>
  );
}

export default DialogHost;
