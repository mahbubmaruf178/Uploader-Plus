import { Show, type JSX } from "solid-js";
import { fileStore } from "../signals";
import { HostUploadDialog } from "./host-upload/HostUploadDialog";

export default function HostUploadModal(): JSX.Element {
  const modal = () => fileStore.hostUploadModal.value;
  return (
    <Show when={modal().open && modal().item ? modal().item : null}>
      {(item) => <HostUploadDialog item={item()} />}
    </Show>
  );
}
