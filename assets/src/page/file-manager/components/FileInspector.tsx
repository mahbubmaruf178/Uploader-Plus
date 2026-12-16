import { Show, type JSX } from "solid-js";
import { fileStore } from "../signals";
import { FileInspectorPanel } from "./file-inspector/FileInspectorPanel";

export default function FileInspector(): JSX.Element {
  return (
    <Show when={fileStore.selectedFile.value}>
      {(file) => <FileInspectorPanel file={file()} />}
    </Show>
  );
}
