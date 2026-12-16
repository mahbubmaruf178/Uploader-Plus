import { Show, type JSX } from "solid-js";
import { Portal } from "solid-js/web";
import { NewFolderRow } from "./folder-picker/NewFolderRow";
import { PickerFooter } from "./folder-picker/PickerFooter";
import { PickerHeader } from "./folder-picker/PickerHeader";
import { PickerPathInput } from "./folder-picker/PickerPathInput";
import { PickerToolbar } from "./folder-picker/PickerToolbar";
import { PickerTreeView } from "./folder-picker/PickerTreeView";
import type { FolderPickerModalProps } from "./folder-picker/types";
import { useFolderPicker } from "./folder-picker/useFolderPicker";

function FolderPickerCard(props: FolderPickerModalProps): JSX.Element {
  const state = useFolderPicker(props);
  return (
    <div
      class="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => props.onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        class="w-full max-w-2xl bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl overflow-visible flex flex-col"
      >
        <PickerHeader title={props.title} onClose={props.onClose} />
        <PickerToolbar state={state} />
        <PickerPathInput state={state} />
        <NewFolderRow state={state} />
        <PickerTreeView state={state} />
        <PickerFooter state={state} onClose={props.onClose} />
      </div>
    </div>
  );
}

export default function FolderPickerModal(props: FolderPickerModalProps): JSX.Element {
  return (
    <Show when={props.open}>
      <Portal>
        <FolderPickerCard
          open={props.open}
          initialPath={props.initialPath}
          title={props.title}
          subtitle={props.subtitle}
          onSelect={props.onSelect}
          onClose={props.onClose}
        />
      </Portal>
    </Show>
  );
}
