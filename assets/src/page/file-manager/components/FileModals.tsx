import { For, Match, Show, Switch, createEffect, createSignal, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { fileStore, actions, type LocalFileEntry } from "../signals";
import { formatBytes } from "../helpers";

export default function FileModals(): JSX.Element {
  return (
    <Show when={fileStore.modalState.value.open}>
      <Switch>
        <Match when={fileStore.modalState.value.type === "newFolder"}>
          <NewFolderModal />
        </Match>
        <Match when={fileStore.modalState.value.type === "rename"}>
          <RenameModal item={fileStore.modalState.value.data} />
        </Match>
        <Match when={fileStore.modalState.value.type === "delete"}>
          <DeleteModal item={fileStore.modalState.value.data} />
        </Match>
        <Match when={fileStore.modalState.value.type === "batchDelete"}>
          <BatchDeleteModal />
        </Match>
      </Switch>
    </Show>
  );
}

function NewFolderModal(): JSX.Element {
  const [folderName, setFolderName] = createSignal("");
  let inputRef: HTMLInputElement | undefined;

  onMount(() => {
    inputRef?.focus();
  });

  const handleSubmit = async (e?: Event) => {
    e?.preventDefault();
    const trimmed = folderName().trim();
    if (!trimmed) return;
    try {
      await actions.mkdir(trimmed);
      actions.closeModal();
      actions.showToast(`Folder "${trimmed}" created`, "success");
    } catch (err: any) {
      actions.showToast(`Failed to create folder: ${err?.message || err}`, "error");
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") actions.closeModal();
    if (e.key === "Enter") void handleSubmit(e);
  };

  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div
        class="bg-[#0D1424] border border-slate-750 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-5 animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
            {Icons.folder("w-5 h-5 text-indigo-400")}
          </div>
          <div>
            <h3 class="text-base font-bold text-slate-100">Create New Folder</h3>
            <p class="text-xs text-slate-400 mt-0.5">Enter a name for the new folder</p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} class="space-y-4">
          <div>
            <input
              ref={inputRef}
              type="text"
              placeholder="e.g. My Documents"
              value={folderName()}
              onInput={(e) => setFolderName(e.currentTarget.value)}
              onKeyDown={handleKeyDown}
              class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-sm text-white placeholder-slate-500 outline-none transition-all"
            />
          </div>

          <div class="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={actions.closeModal}
              class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!folderName().trim()}
              class="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center gap-1.5"
            >
              Create Folder
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function RenameModal(props: { item: LocalFileEntry | null }): JSX.Element {
  const [newName, setNewName] = createSignal(props.item?.name || "");
  let inputRef: HTMLInputElement | undefined;

  createEffect(() => {
    const it = props.item;
    if (!it) return;
    setNewName(it.name || "");
    queueMicrotask(() => {
      if (inputRef) {
        inputRef.focus();
        const dotIndex = it.name.lastIndexOf(".");
        if (it.type !== "folder" && dotIndex > 0) {
          inputRef.setSelectionRange(0, dotIndex);
        } else {
          inputRef.select();
        }
      }
    });
  });

  const handleSubmit = async (e?: Event) => {
    e?.preventDefault();
    const it = props.item;
    if (!it) return;
    const trimmed = newName().trim();
    if (!trimmed || trimmed === it.name) {
      actions.closeModal();
      return;
    }
    try {
      await actions.rename(it.name, trimmed);
      actions.closeModal();
      actions.showToast(`Renamed to "${trimmed}"`, "success");
    } catch (err: any) {
      actions.showToast(`Failed to rename: ${err?.message || err}`, "error");
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") actions.closeModal();
    if (e.key === "Enter") void handleSubmit(e);
  };

  return (
    <Show when={props.item}>
      {(item) => (
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
          <div
            class="bg-[#0D1424] border border-slate-750 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-5 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                {Icons.edit("w-5 h-5 text-amber-400")}
              </div>
              <div>
                <h3 class="text-base font-bold text-slate-100">
                  Rename {item().type === "folder" ? "Folder" : "File"}
                </h3>
                <p class="text-xs text-slate-400 mt-0.5 truncate max-w-xs">{item().name}</p>
              </div>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} class="space-y-4">
              <div>
                <input
                  ref={inputRef}
                  type="text"
                  value={newName()}
                  onInput={(e) => setNewName(e.currentTarget.value)}
                  onKeyDown={handleKeyDown}
                  class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-sm text-white outline-none transition-all"
                />
              </div>

              <div class="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={actions.closeModal}
                  class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newName().trim() || newName().trim() === item().name}
                  class="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Show>
  );
}

function DeleteModal(props: { item: LocalFileEntry | null }): JSX.Element {
  return (
    <Show when={props.item}>
      {(item) => {
        const isFolder = () => item().type === "folder";

        const handleConfirm = async () => {
          const it = item();
          try {
            await actions.delete(it.name);
            actions.closeModal();
            if (fileStore.selectedFile.value?.name === it.name) {
              fileStore.selectedFile.value = null;
            }
            actions.showToast(`Deleted ${it.name}`, "success");
          } catch (err: any) {
            actions.showToast(`Failed to delete: ${err?.message || err}`, "error");
          }
        };

        return (
          <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
            <div
              class="bg-[#0D1424] border border-rose-500/30 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-5 animate-scaleUp"
              onClick={(e) => e.stopPropagation()}
            >
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
                  {Icons.trash("w-5 h-5 text-rose-400")}
                </div>
                <div>
                  <h3 class="text-base font-bold text-slate-100">
                    Delete {isFolder() ? "Folder" : "File"}?
                  </h3>
                  <p class="text-xs text-slate-400 mt-0.5">This action cannot be undone.</p>
                </div>
              </div>

              <div class="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs space-y-1">
                <div class="font-semibold text-slate-200 truncate">{item().name}</div>
                <div class="text-[11px] text-slate-400 font-mono">
                  {isFolder()
                    ? `${item().item_count || 0} items inside`
                    : formatBytes(item().size)}{" "}
                  • {item().date}
                </div>
                <Show when={isFolder()}>
                  <div class="pt-2 text-rose-400 text-[11px] font-semibold flex items-center gap-1.5">
                    {Icons.alertTriangle("w-4 h-4 text-rose-400 shrink-0")}
                    <span>All nested subfolders and files will be permanently erased.</span>
                  </div>
                </Show>
              </div>

              <div class="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={actions.closeModal}
                  class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirm()}
                  class="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  Delete Permanently
                </button>
              </div>
            </div>
          </div>
        );
      }}
    </Show>
  );
}

function BatchDeleteModal(): JSX.Element {
  const selected = () => fileStore.selectedItems.value;
  const count = () => selected().length;
  const totalSize = () => fileStore.selectedTotalSize.value;

  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div
        class="bg-[#0D1424] border border-rose-500/30 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-5 animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
            {Icons.trash("w-5 h-5 text-rose-400")}
          </div>
          <div>
            <h3 class="text-base font-bold text-slate-100">Delete {count()} Selected Item(s)?</h3>
            <p class="text-xs text-slate-400 mt-0.5">
              Permanent deletion of selected items ({formatBytes(totalSize())})
            </p>
          </div>
        </div>

        <div class="max-h-48 overflow-y-auto rounded-xl bg-slate-900/80 border border-slate-800 p-2 divide-y divide-slate-800/60 scrollbar-thin">
          <For each={selected()}>
            {(item) => (
              <div class="py-1.5 px-2 flex items-center justify-between text-xs">
                <span class="truncate max-w-[280px] text-slate-200 font-medium">{item.name}</span>
                <span class="text-slate-400 font-mono text-[11px] shrink-0">
                  {item.type === "folder" ? "folder" : formatBytes(item.size)}
                </span>
              </div>
            )}
          </For>
        </div>

        <div class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 font-medium flex items-center gap-2">
          {Icons.alertTriangle("w-4 h-4 text-rose-400 shrink-0")}
          <span>This action is permanent and cannot be undone.</span>
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={actions.closeModal}
            class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void actions.batchDelete()}
            class="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center gap-1.5"
          >
            Delete {count()} Items
          </button>
        </div>
      </div>
    </div>
  );
}
