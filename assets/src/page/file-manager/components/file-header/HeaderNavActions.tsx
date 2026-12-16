import type { JSX } from "solid-js";
import { actions, fileStore } from "../../signals";

function NavButton(props: { title: string; disabled?: boolean; onClick: () => void; path: string }): JSX.Element {
  return (
    <button
      class="p-1.5 rounded-md hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
      title={props.title}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d={props.path} />
      </svg>
    </button>
  );
}

function NavHistoryButtons(): JSX.Element {
  const isRoot = () =>
    !fileStore.currentPath.value || fileStore.currentPath.value === "." || fileStore.currentPath.value === "/";
  return (
    <div class="flex items-center bg-slate-800 rounded-lg p-1 border border-slate-700">
      <NavButton title="Back" onClick={actions.goBack} disabled={fileStore.backStack.value.length === 0} path="M15 19l-7-7 7-7" />
      <NavButton title="Up" onClick={actions.goUp} disabled={isRoot()} path="M5 15l7-7 7 7" />
      <NavButton
        title="Refresh"
        onClick={() => void actions.fetchList()}
        path="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </div>
  );
}

function HeaderUploadButtons(props: { onUploadClick: () => void }): JSX.Element {
  return (
    <>
      <button
        class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
        onClick={props.onUploadClick}
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
        Upload
      </button>
      <button
        class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
        onClick={() => actions.openModal("newFolder")}
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
        </svg>
        New Folder
      </button>
    </>
  );
}

export function HeaderNavActions(props: { onUploadClick: () => void }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-2">
      <NavHistoryButtons />
      <div class="w-px h-6 bg-slate-700 mx-1" />
      <HeaderUploadButtons onUploadClick={props.onUploadClick} />
    </div>
  );
}
