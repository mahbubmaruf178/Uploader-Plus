import { For, type JSX } from "solid-js";
import type { LocalFileEntry } from "../../signals";
import { FileTableHeader } from "./FileTableHeader";
import { FileTableRow, FolderTableRow } from "./FileTableRows";

interface FileListTableProps {
  folders: LocalFileEntry[];
  files: LocalFileEntry[];
  isSelected: (name: string) => boolean;
  isInspected: (name: string) => boolean;
}

export function FileListTable(props: FileListTableProps): JSX.Element {
  return (
    <div class="space-y-6 pb-16">
      <div class="bg-[#0D1424]/40 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <FileTableHeader />
            <tbody class="divide-y divide-slate-800/40 text-xs">
              <For each={props.folders}>
                {(folder) => <FolderTableRow folder={folder} selected={props.isSelected(folder.name)} />}
              </For>
              <For each={props.files}>
                {(file) => (
                  <FileTableRow
                    file={file}
                    selected={props.isSelected(file.name)}
                    inspected={props.isInspected(file.name)}
                  />
                )}
              </For>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
