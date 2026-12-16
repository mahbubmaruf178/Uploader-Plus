import type { JSX } from "solid-js";
import type { DialogItem } from "@/types/app";
import {
  VARIANT_STYLES,
  confirmDialog,
  dismissDialog,
  parseFormattedMessage,
  type DialogUiState,
} from "./dialogHelpers";
import { DialogBackdrop, DialogBody, DialogFooter, DialogHeader } from "./DialogSections";

function copyDialogText(raw: string, setCopied: (v: boolean) => void): void {
  try {
    void navigator.clipboard.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  } catch (_) {}
}

export function DialogCard(props: { dialog: DialogItem; state: DialogUiState }): JSX.Element {
  const style = () => VARIANT_STYLES[props.dialog.variant] || VARIANT_STYLES.info;
  const parsed = () => parseFormattedMessage(props.dialog.message);
  const onCancel = () => dismissDialog(props.dialog.type);
  const onSubmit = (e: SubmitEvent) => {
    e.preventDefault();
    confirmDialog(props.dialog.type, props.state.inputVal());
  };

  return (
    <DialogBackdrop onCancel={onCancel}>
      <form onSubmit={onSubmit} class="w-full max-w-md bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-scaleUp">
        <DialogHeader dialog={props.dialog} style={style()} code={parsed().code} onCancel={onCancel} />
        <DialogBody dialog={props.dialog} parsed={parsed()} state={props.state} onCopy={() => copyDialogText(parsed().raw, props.state.setCopied)} />
        <DialogFooter dialog={props.dialog} confirmBtnClass={style().confirmBtn} confirmBtnRef={props.state.setConfirmRef} onCancel={onCancel} />
      </form>
    </DialogBackdrop>
  );
}
