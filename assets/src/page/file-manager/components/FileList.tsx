import { For, Show, createMemo, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ListSkeleton } from "@/components/Skeleton";
import {
  getFileFormatIcon,
  getFileFormatBadgeStyle,
  getFileExtension,
  formatBytes,
} from "../helpers";
import { fileStore, actions } from "../signals";

const FOLDER_COLORS = [
  "from-indigo-500/10 to-purple-500/5 hover:from-indigo-500/15 hover:to-purple-500/10 text-indigo-400 border-indigo-500/20",
  "from-sky-500/10 to-blue-500/5 hover:from-sky-500/15 hover:to-blue-500/10 text-sky-400 border-sky-500/20",
  "from-amber-500/10 to-orange-500/5 hover:from-amber-500/15 hover:to-orange-500/10 text-amber-400 border-amber-500/20",
  "from-fuchsia-500/10 to-pink-500/5 hover:from-fuchsia-500/15 hover:to-pink-500/10 text-fuchsia-400 border-fuchsia-500/20",
  "from-emerald-500/10 to-teal-500/5 hover:from-emerald-500/15 hover:to-teal-500/10 text-emerald-400 border-emerald-500/20",
];

export default function FileList(): JSX.Element {
  const visible = () => fileStore.visibleFiles.value;
  const folders = createMemo(() => visible().filter((f) => f.type === "folder"));
  const filesOnly = createMemo(() => visible().filter((f) => f.type === "file"));
  const selectedSet = createMemo(() => new Set(fileStore.selectedFiles.value));

  const SortIndicator = (props: { col: "name" | "date" | "size" }) => (
    <Show when={fileStore.sortKey.value === props.col}>
      <span class="ml-1 text-indigo-400">{fileStore.sortDir.value === "asc" ? "↑" : "↓"}</span>
    </Show>
  );

  return (
    <Show
      when={!fileStore.isLoading.value || visible().length > 0}
      fallback={<ListSkeleton rows={6} />}
    >
    <Show
      when={visible().length > 0}
      fallback={
        <div class="flex flex-col items-center justify-center py-24 text-slate-500">
          <div class="bg-slate-800/50 p-6 rounded-full mb-4">
            <svg class="w-12 h-12 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.5"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <p class="text-lg font-medium text-slate-400">
            {fileStore.listError.value ? "Unable to load folder" : "No files found"}
          </p>
          <p class="mt-1 text-center px-4 text-sm max-w-xs mx-auto">
            {fileStore.listError.value
              ? fileStore.listError.value
              : fileStore.query.value || fileStore.categoryFilter.value !== "ALL"
                ? "No items match your active filters. Try resetting the search or category tab."
                : "This folder is empty. Upload items or drag files here to start."}
          </p>
        </div>
      }
    >
      <Show
        when={fileStore.view.value === "grid"}
        fallback={
          /* List View (Interactive Sortable Table) */
          <div class="space-y-6 pb-16">
            <div class="bg-[#0D1424]/40 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-slate-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider bg-slate-950/40 select-none">
                      <th class="py-3 px-4 w-12 text-center">
                        <input
                          type="checkbox"
                          checked={fileStore.isAllSelected.value}
                          onChange={actions.toggleSelectAll}
                          class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-4 h-4"
                        />
                      </th>
                      <th
                        class="py-3 px-4 cursor-pointer hover:text-white transition-colors"
                        onClick={() => actions.toggleSort("name")}
                      >
                        <div class="flex items-center gap-1">
                          <span>Name</span>
                          <SortIndicator col="name" />
                        </div>
                      </th>
                      <th
                        class="py-3 px-4 w-44 cursor-pointer hover:text-white transition-colors"
                        onClick={() => actions.toggleSort("date")}
                      >
                        <div class="flex items-center gap-1">
                          <span>Date Modified</span>
                          <SortIndicator col="date" />
                        </div>
                      </th>
                      <th class="py-3 px-4 w-28">Format</th>
                      <th
                        class="py-3 px-4 w-32 text-right cursor-pointer hover:text-white transition-colors"
                        onClick={() => actions.toggleSort("size")}
                      >
                        <div class="flex items-center justify-end gap-1">
                          <span>Size</span>
                          <SortIndicator col="size" />
                        </div>
                      </th>
                      <th class="py-3 px-4 w-24 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/40 text-xs">
                    {/* Render Folders in List */}
                    <For each={folders()}>
                      {(folder) => {
                        const isSelected = () => selectedSet().has(folder.name);
                        return (
                          <tr
                            onClick={() => actions.openFolder(folder.name)}
                            onContextMenu={(e) => actions.openMenu(e, folder)}
                            class={`group hover:bg-slate-800/30 transition-colors cursor-pointer ${
                              isSelected() ? "bg-indigo-950/20" : ""
                            }`}
                          >
                            <td class="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected()}
                                onChange={() => actions.toggleSelect(folder.name)}
                                class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-3.5 h-3.5"
                              />
                            </td>
                            <td class="py-3 px-4 font-semibold text-slate-200">
                              <div class="flex items-center gap-3">
                                <span class="inline-flex shrink-0 text-amber-400">
                                  {Icons.folder("w-5 h-5")}
                                </span>
                                <span
                                  class="truncate max-w-[320px] font-bold text-slate-100"
                                  title={folder.name}
                                >
                                  {folder.name}
                                </span>
                              </div>
                            </td>
                            <td class="py-3 px-4 text-slate-400 font-mono">{folder.date}</td>
                            <td class="py-3 px-4">
                              <span class="px-2 py-0.5 rounded-md font-mono text-[9px] font-extrabold uppercase border bg-indigo-500/10 text-indigo-400 border-indigo-500/20">
                                FOLDER
                              </span>
                            </td>
                            <td class="py-3 px-4 text-right text-slate-400 font-semibold font-mono">
                              {folder.item_count != null ? `${folder.item_count} items` : "-"}
                            </td>
                            <td class="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={(e) => actions.openMenu(e, folder)}
                                class="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                                title="Actions"
                              >
                                <svg
                                  class="w-4 h-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
                                  />
                                </svg>
                              </button>
                            </td>
                          </tr>
                        );
                      }}
                    </For>

                    {/* Render Files in List */}
                    <For each={filesOnly()}>
                      {(file) => {
                        const ext = getFileExtension(file.name);
                        const isSelected = () => selectedSet().has(file.name);
                        const isInspected = () => fileStore.selectedFile.value?.name === file.name;
                        return (
                          <tr
                            onClick={() => {
                              fileStore.selectedFile.value = isInspected() ? null : file;
                            }}
                            onContextMenu={(e) => actions.openMenu(e, file)}
                            class={`group hover:bg-slate-800/30 transition-colors cursor-pointer ${
                              isInspected()
                                ? "bg-indigo-600/15"
                                : isSelected()
                                  ? "bg-indigo-950/25"
                                  : ""
                            }`}
                          >
                            <td class="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected()}
                                onChange={() => actions.toggleSelect(file.name)}
                                class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-3.5 h-3.5"
                              />
                            </td>
                            <td class="py-3 px-4 font-semibold text-slate-200">
                              <div class="flex items-center gap-3">
                                <span class="inline-flex shrink-0">
                                  {getFileFormatIcon(ext, "w-4 h-4")}
                                </span>
                                <span class="truncate max-w-[320px]" title={file.name}>
                                  {file.name}
                                </span>
                              </div>
                            </td>
                            <td class="py-3 px-4 text-slate-400 font-mono">{file.date}</td>
                            <td class="py-3 px-4">
                              <span
                                class={`px-2 py-0.5 rounded-md font-mono text-[9px] font-extrabold uppercase border ${getFileFormatBadgeStyle(ext)}`}
                              >
                                {ext}
                              </span>
                            </td>
                            <td class="py-3 px-4 text-right text-slate-300 font-semibold font-mono">
                              {formatBytes(file.size)}
                            </td>
                            <td class="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <div class="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => actions.downloadItem(file)}
                                  class="p-1 rounded text-slate-400 hover:text-indigo-400 hover:bg-slate-800 transition-colors"
                                  title="Download File"
                                >
                                  <svg
                                    class="w-4 h-4"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      stroke-linecap="round"
                                      stroke-linejoin="round"
                                      stroke-width="2"
                                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                                    />
                                  </svg>
                                </button>
                                <button
                                  onClick={(e) => actions.openMenu(e, file)}
                                  class="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                                  title="More options"
                                >
                                  <svg
                                    class="w-4 h-4"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      stroke-linecap="round"
                                      stroke-linejoin="round"
                                      stroke-width="2"
                                      d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
                                    />
                                  </svg>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      }}
                    </For>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        }
      >
        {/* Grid View */}
        <div class="space-y-8 pb-16">
          {/* Folders Section */}
          <Show when={folders().length > 0}>
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <h2 class="text-xs font-bold text-slate-400 tracking-wider uppercase">
                  Folders ({folders().length})
                </h2>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                <For each={folders()}>
                  {(folder, idx) => {
                    const color = () => FOLDER_COLORS[idx() % FOLDER_COLORS.length];
                    const isSelected = () => selectedSet().has(folder.name);
                    return (
                      <div
                        onClick={() => actions.openFolder(folder.name)}
                        onContextMenu={(e) => actions.openMenu(e, folder)}
                        class={`group relative p-5 rounded-2xl border bg-gradient-to-br transition-all duration-200 cursor-pointer flex flex-col justify-between h-34 hover:scale-[1.01] hover:shadow-lg ${
                          isSelected() ? "ring-2 ring-indigo-500 border-indigo-500" : ""
                        } ${color()}`}
                      >
                        <div class="flex justify-between items-start">
                          <span class="inline-flex text-amber-400">{Icons.folder("w-7 h-7")}</span>
                          <div class="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected()}
                              onChange={() => actions.toggleSelect(folder.name)}
                              class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-4 h-4"
                            />
                            <button
                              onClick={(e) => actions.openMenu(e, folder)}
                              class="p-1 rounded-md text-slate-400 hover:text-white hover:bg-black/20 transition-colors opacity-0 group-hover:opacity-100"
                            >
                              <svg
                                class="w-3.5 h-3.5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  stroke-width="2"
                                  d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>
                        <div>
                          <h3 class="font-bold text-slate-100 text-sm truncate" title={folder.name}>
                            {folder.name}
                          </h3>
                          <p class="text-[10px] text-slate-400 font-semibold mt-1 font-mono">
                            {folder.item_count != null ? `${folder.item_count} items` : "Folder"} •{" "}
                            {folder.date}
                          </p>
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </div>
          </Show>

          {/* Files Grid Section */}
          <Show when={filesOnly().length > 0}>
            <div class="space-y-3">
              <h2 class="text-xs font-bold text-slate-400 tracking-wider uppercase">
                Files ({filesOnly().length})
              </h2>
              <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
                <For each={filesOnly()}>
                  {(file) => {
                    const ext = getFileExtension(file.name);
                    const isSelected = () => selectedSet().has(file.name);
                    const isInspected = () => fileStore.selectedFile.value?.name === file.name;
                    return (
                      <div
                        onClick={() => {
                          fileStore.selectedFile.value = isInspected() ? null : file;
                        }}
                        onContextMenu={(e) => actions.openMenu(e, file)}
                        class={`group relative p-3.5 rounded-2xl border transition-all duration-150 cursor-pointer flex flex-col justify-between h-40 select-none ${
                          isInspected()
                            ? "bg-indigo-600/15 border-indigo-500 shadow-md shadow-indigo-950/40"
                            : isSelected()
                              ? "bg-indigo-950/30 border-indigo-500/80"
                              : "bg-[#0D1424]/60 hover:bg-[#0D1424] border-slate-800/80 hover:border-slate-700"
                        }`}
                      >
                        {/* Top row: Checkbox and menu */}
                        <div class="flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected()}
                            onChange={() => actions.toggleSelect(file.name)}
                            class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-3.5 h-3.5"
                          />
                          <button
                            onClick={(e) => actions.openMenu(e, file)}
                            class="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors opacity-0 group-hover:opacity-100"
                          >
                            <svg
                              class="w-3.5 h-3.5"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
                              />
                            </svg>
                          </button>
                        </div>

                        {/* Center Format Icon */}
                        <div class="flex flex-col items-center justify-center my-auto">
                          <span class="inline-flex">{getFileFormatIcon(ext, "w-8 h-8")}</span>
                          <span
                            class={`mt-1.5 px-1.5 py-0.2 rounded font-mono text-[9px] font-extrabold uppercase border ${getFileFormatBadgeStyle(ext)}`}
                          >
                            {ext}
                          </span>
                        </div>

                        {/* Bottom Name & Size */}
                        <div class="min-w-0">
                          <p class="font-semibold text-slate-200 text-xs truncate" title={file.name}>
                            {file.name}
                          </p>
                          <p class="text-[10px] text-slate-400 font-mono font-medium mt-0.5">
                            {formatBytes(file.size)}
                          </p>
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </div>
          </Show>
        </div>
      </Show>
    </Show>
    </Show>
  );
}
