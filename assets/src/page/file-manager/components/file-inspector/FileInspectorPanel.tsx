import { createMemo, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { getFileExtension, getStreamUrl, joinPath } from "../../helpers";
import { fileStore, type LocalFileEntry } from "../../signals";
import { useFileTextPreview } from "./useFileTextPreview";
import { FilePreview } from "./FilePreviewMedia";
import { FileMetadataFields } from "./FileMetadataFields";
import { FileInspectorActions } from "./FileInspectorActions";

function InspectorHeader(props: { onClose: () => void }): JSX.Element {
  return (
    <div class="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
      <h2 class="text-sm font-bold text-slate-200">File Details</h2>
      <button
        onClick={props.onClose}
        class="p-1 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}

export function FileInspectorPanel(props: { file: LocalFileEntry }): JSX.Element {
  const ext = createMemo(() => getFileExtension(props.file.name));
  const fullPath = createMemo(() => joinPath(fileStore.currentPath.value, props.file.name));
  const streamUrl = createMemo(() => getStreamUrl(fullPath()));
  const { textContent, loadingText } = useFileTextPreview(ext, fullPath);
  const close = () => {
    fileStore.selectedFile.value = null;
  };

  return (
    <>
      <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden" onClick={close} />
      <aside class="fixed inset-y-0 right-0 z-50 w-full sm:w-84 lg:static lg:z-auto lg:w-84 bg-[#0B0F19] border-l border-slate-800 flex flex-col h-full shrink-0 select-none shadow-2xl lg:shadow-none animate-slideLeft">
        <InspectorHeader onClose={close} />
        <div class="flex-1 overflow-y-auto p-5 space-y-5 scrollbar-thin">
          <FilePreview
            name={props.file.name}
            ext={ext()}
            url={streamUrl()}
            text={textContent()}
            loadingText={loadingText()}
          />
          <FileMetadataFields file={props.file} ext={ext()} />
          <div class="h-px bg-slate-800" />
          <FileInspectorActions file={props.file} />
        </div>
      </aside>
    </>
  );
}
