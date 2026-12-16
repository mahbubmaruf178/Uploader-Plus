import { Show, createMemo, type JSX } from "solid-js";
import { fileStore } from "../signals";
import { BatchBarButtons, BatchSelectionBadge } from "./batch-action-bar/BatchBarButtons";

export default function BatchActionBar(): JSX.Element {
  const count = () => fileStore.selectedFiles.value.length;
  const selectedFilesOnly = createMemo(() =>
    fileStore.selectedItems.value.filter((f) => f.type !== "folder")
  );

  return (
    <Show when={count() > 0}>
      <div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 animate-slideUp">
        <div class="bg-[#0D1424]/90 backdrop-blur-xl border border-indigo-500/30 shadow-2xl shadow-indigo-950/50 rounded-2xl px-5 py-3 flex items-center gap-4 text-xs select-none">
          <BatchSelectionBadge count={count()} />
          <BatchBarButtons count={count()} files={selectedFilesOnly()} />
        </div>
      </div>
    </Show>
  );
}
