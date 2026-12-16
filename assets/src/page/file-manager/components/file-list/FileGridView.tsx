import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes, getFileExtension, getFileFormatBadgeStyle, getFileFormatIcon } from "../../helpers";
import { actions, fileStore, type LocalFileEntry } from "../../signals";
import { MoreDotsIcon } from "./ListIcons";

const FOLDER_COLORS = [
  "from-indigo-500/10 to-purple-500/5 hover:from-indigo-500/15 hover:to-purple-500/10 text-indigo-400 border-indigo-500/20",
  "from-sky-500/10 to-blue-500/5 hover:from-sky-500/15 hover:to-blue-500/10 text-sky-400 border-sky-500/20",
  "from-amber-500/10 to-orange-500/5 hover:from-amber-500/15 hover:to-orange-500/10 text-amber-400 border-amber-500/20",
  "from-fuchsia-500/10 to-pink-500/5 hover:from-fuchsia-500/15 hover:to-pink-500/10 text-fuchsia-400 border-fuchsia-500/20",
  "from-emerald-500/10 to-teal-500/5 hover:from-emerald-500/15 hover:to-teal-500/10 text-emerald-400 border-emerald-500/20",
];

function FolderCardTop(props: { folder: LocalFileEntry; selected: boolean }): JSX.Element {
  return (
    <div class="flex justify-between items-start">
      <span class="inline-flex text-amber-400">{Icons.folder("w-7 h-7")}</span>
      <div class="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={props.selected}
          onChange={() => actions.toggleSelect(props.folder.name)}
          class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-4 h-4"
        />
        <button
          onClick={(e) => actions.openMenu(e, props.folder)}
          class="p-1 rounded-md text-slate-400 hover:text-white hover:bg-black/20 transition-colors opacity-0 group-hover:opacity-100"
        >
          <MoreDotsIcon class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function FolderGridCard(props: { folder: LocalFileEntry; idx: number; selected: boolean }): JSX.Element {
  const color = () => FOLDER_COLORS[props.idx % FOLDER_COLORS.length];
  return (
    <div
      onClick={() => actions.openFolder(props.folder.name)}
      onContextMenu={(e) => actions.openMenu(e, props.folder)}
      class={`group relative p-5 rounded-2xl border bg-gradient-to-br transition-all duration-200 cursor-pointer flex flex-col justify-between h-34 hover:scale-[1.01] hover:shadow-lg ${
        props.selected ? "ring-2 ring-indigo-500 border-indigo-500" : ""
      } ${color()}`}
    >
      <FolderCardTop folder={props.folder} selected={props.selected} />
      <div>
        <h3 class="font-bold text-slate-100 text-sm truncate" title={props.folder.name}>{props.folder.name}</h3>
        <p class="text-[10px] text-slate-400 font-semibold mt-1 font-mono">
          {props.folder.item_count != null ? `${props.folder.item_count} items` : "Folder"} • {props.folder.date}
        </p>
      </div>
    </div>
  );
}

function FileCardTopBar(props: { file: LocalFileEntry; selected: boolean }): JSX.Element {
  return (
    <div class="flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
      <input
        type="checkbox"
        checked={props.selected}
        onChange={() => actions.toggleSelect(props.file.name)}
        class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-3.5 h-3.5"
      />
      <button
        onClick={(e) => actions.openMenu(e, props.file)}
        class="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors opacity-0 group-hover:opacity-100"
      >
        <MoreDotsIcon class="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function FileGridCard(props: { file: LocalFileEntry; selected: boolean; inspected: boolean }): JSX.Element {
  const ext = () => getFileExtension(props.file.name);
  const cardCls = () =>
    props.inspected
      ? "bg-indigo-600/15 border-indigo-500 shadow-md shadow-indigo-950/40"
      : props.selected
        ? "bg-indigo-950/30 border-indigo-500/80"
        : "bg-[#0D1424]/60 hover:bg-[#0D1424] border-slate-800/80 hover:border-slate-700";
  return (
    <div
      onClick={() => { fileStore.selectedFile.value = props.inspected ? null : props.file; }}
      onContextMenu={(e) => actions.openMenu(e, props.file)}
      class={`group relative p-3.5 rounded-2xl border transition-all duration-150 cursor-pointer flex flex-col justify-between h-40 select-none ${cardCls()}`}
    >
      <FileCardTopBar file={props.file} selected={props.selected} />
      <div class="flex flex-col items-center justify-center my-auto">
        <span class="inline-flex">{getFileFormatIcon(ext(), "w-8 h-8")}</span>
        <span class={`mt-1.5 px-1.5 py-0.2 rounded font-mono text-[9px] font-extrabold uppercase border ${getFileFormatBadgeStyle(ext())}`}>
          {ext()}
        </span>
      </div>
      <div class="min-w-0">
        <p class="font-semibold text-slate-200 text-xs truncate" title={props.file.name}>{props.file.name}</p>
        <p class="text-[10px] text-slate-400 font-mono font-medium mt-0.5">{formatBytes(props.file.size)}</p>
      </div>
    </div>
  );
}

interface FileGridViewProps {
  folders: LocalFileEntry[];
  files: LocalFileEntry[];
  isSelected: (name: string) => boolean;
  isInspected: (name: string) => boolean;
}

export function FileGridView(props: FileGridViewProps): JSX.Element {
  return (
    <div class="space-y-8 pb-16">
      <Show when={props.folders.length > 0}>
        <div class="space-y-3">
          <h2 class="text-xs font-bold text-slate-400 tracking-wider uppercase">Folders ({props.folders.length})</h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <For each={props.folders}>
              {(folder, idx) => <FolderGridCard folder={folder} idx={idx()} selected={props.isSelected(folder.name)} />}
            </For>
          </div>
        </div>
      </Show>
      <Show when={props.files.length > 0}>
        <div class="space-y-3">
          <h2 class="text-xs font-bold text-slate-400 tracking-wider uppercase">Files ({props.files.length})</h2>
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
            <For each={props.files}>
              {(file) => <FileGridCard file={file} selected={props.isSelected(file.name)} inspected={props.isInspected(file.name)} />}
            </For>
          </div>
        </div>
      </Show>
    </div>
  );
}
