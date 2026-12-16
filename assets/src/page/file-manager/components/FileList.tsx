import { Show, createMemo, createSelector, type JSX } from "solid-js";
import { ListSkeleton } from "@/components/Skeleton";
import { fileStore } from "../signals";
import { EmptyFileState } from "./file-list/EmptyFileState";
import { FileGridView } from "./file-list/FileGridView";
import { FileListTable } from "./file-list/FileListTable";

export default function FileList(): JSX.Element {
  const visible = () => fileStore.visibleFiles.value;
  const folders = createMemo(() => visible().filter((f) => f.type === "folder"));
  const filesOnly = createMemo(() => visible().filter((f) => f.type === "file"));
  const selectedSet = createMemo(() => new Set(fileStore.selectedFiles.value));
  const isInspected = createSelector(() => fileStore.selectedFile.value?.name || "");
  const isSelected = (name: string) => selectedSet().has(name);

  return (
    <Show when={!fileStore.isLoading.value || visible().length > 0} fallback={<ListSkeleton rows={6} />}>
      <Show when={visible().length > 0} fallback={<EmptyFileState />}>
        <Show
          when={fileStore.view.value === "grid"}
          fallback={<FileListTable folders={folders()} files={filesOnly()} isSelected={isSelected} isInspected={isInspected} />}
        >
          <FileGridView folders={folders()} files={filesOnly()} isSelected={isSelected} isInspected={isInspected} />
        </Show>
      </Show>
    </Show>
  );
}
