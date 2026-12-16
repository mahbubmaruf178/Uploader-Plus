import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes, getFileExtension, getFileFormatBadgeStyle, getFileFormatIcon } from "../../helpers";
import { actions, fileStore, type LocalFileEntry } from "../../signals";
import { DownloadFileIcon, MoreDotsIcon } from "./ListIcons";

function RowCheckboxCell(props: { name: string; selected: boolean }): JSX.Element {
  return (
    <td class="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
      <input
        type="checkbox"
        checked={props.selected}
        onChange={() => actions.toggleSelect(props.name)}
        class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-3.5 h-3.5"
      />
    </td>
  );
}

function FolderRowMenuCell(props: { folder: LocalFileEntry }): JSX.Element {
  return (
    <td class="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={(e) => actions.openMenu(e, props.folder)}
        class="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        title="Actions"
      >
        <MoreDotsIcon />
      </button>
    </td>
  );
}

export function FolderTableRow(props: { folder: LocalFileEntry; selected: boolean }): JSX.Element {
  return (
    <tr
      onClick={() => actions.openFolder(props.folder.name)}
      onContextMenu={(e) => actions.openMenu(e, props.folder)}
      class={`group hover:bg-slate-800/30 transition-colors cursor-pointer ${props.selected ? "bg-indigo-950/20" : ""}`}
    >
      <RowCheckboxCell name={props.folder.name} selected={props.selected} />
      <td class="py-3 px-4 font-semibold text-slate-200">
        <div class="flex items-center gap-3">
          <span class="inline-flex shrink-0 text-amber-400">{Icons.folder("w-5 h-5")}</span>
          <span class="truncate max-w-[320px] font-bold text-slate-100" title={props.folder.name}>{props.folder.name}</span>
        </div>
      </td>
      <td class="py-3 px-4 text-slate-400 font-mono">{props.folder.date}</td>
      <td class="py-3 px-4">
        <span class="px-2 py-0.5 rounded-md font-mono text-[9px] font-extrabold uppercase border bg-indigo-500/10 text-indigo-400 border-indigo-500/20">FOLDER</span>
      </td>
      <td class="py-3 px-4 text-right text-slate-400 font-semibold font-mono">
        {props.folder.item_count != null ? `${props.folder.item_count} items` : "-"}
      </td>
      <FolderRowMenuCell folder={props.folder} />
    </tr>
  );
}

function FileRowActions(props: { file: LocalFileEntry }): JSX.Element {
  return (
    <td class="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
      <div class="flex items-center justify-center gap-1">
        <button onClick={() => actions.downloadItem(props.file)} class="p-1 rounded text-slate-400 hover:text-indigo-400 hover:bg-slate-800 transition-colors" title="Download File">
          <DownloadFileIcon />
        </button>
        <button onClick={(e) => actions.openMenu(e, props.file)} class="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors" title="More options">
          <MoreDotsIcon />
        </button>
      </div>
    </td>
  );
}

function FileNameCell(props: { name: string; ext: string }): JSX.Element {
  return (
    <td class="py-3 px-4 font-semibold text-slate-200">
      <div class="flex items-center gap-3">
        <span class="inline-flex shrink-0">{getFileFormatIcon(props.ext, "w-4 h-4")}</span>
        <span class="truncate max-w-[320px]" title={props.name}>{props.name}</span>
      </div>
    </td>
  );
}

export function FileTableRow(props: {
  file: LocalFileEntry;
  selected: boolean;
  inspected: boolean;
}): JSX.Element {
  const ext = () => getFileExtension(props.file.name);
  const rowBg = () => (props.inspected ? "bg-indigo-600/15" : props.selected ? "bg-indigo-950/25" : "");
  return (
    <tr
      onClick={() => { fileStore.selectedFile.value = props.inspected ? null : props.file; }}
      onContextMenu={(e) => actions.openMenu(e, props.file)}
      class={`group hover:bg-slate-800/30 transition-colors cursor-pointer ${rowBg()}`}
    >
      <RowCheckboxCell name={props.file.name} selected={props.selected} />
      <FileNameCell name={props.file.name} ext={ext()} />
      <td class="py-3 px-4 text-slate-400 font-mono">{props.file.date}</td>
      <td class="py-3 px-4">
        <span class={`px-2 py-0.5 rounded-md font-mono text-[9px] font-extrabold uppercase border ${getFileFormatBadgeStyle(ext())}`}>
          {ext()}
        </span>
      </td>
      <td class="py-3 px-4 text-right text-slate-300 font-semibold font-mono">{formatBytes(props.file.size)}</td>
      <FileRowActions file={props.file} />
    </tr>
  );
}
