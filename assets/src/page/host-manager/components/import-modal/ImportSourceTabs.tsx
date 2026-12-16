import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { handleImportFile, importRawJSONSignal, parseImportJSON } from "../../signals";

function ImportTabButtons(props: { activeTab: "file" | "paste"; onChange: (tab: "file" | "paste") => void }): JSX.Element {
  const cls = (tab: "file" | "paste") =>
    props.activeTab === tab ? "bg-indigo-600 text-white" : "bg-slate-900 text-slate-400 hover:text-slate-200";
  return (
    <div class="flex items-center gap-2 border-b border-slate-800 pb-2">
      <button type="button" onClick={() => props.onChange("file")} class={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${cls("file")}`}>
        {Icons.folder("w-3.5 h-3.5")} <span>Upload JSON File</span>
      </button>
      <button type="button" onClick={() => props.onChange("paste")} class={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${cls("paste")}`}>
        {Icons.edit("w-3.5 h-3.5")} <span>Paste Raw JSON</span>
      </button>
    </div>
  );
}

function DropzoneBox(props: { onClick: () => void; onDrop: (e: DragEvent) => void }): JSX.Element {
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={props.onDrop}
      onClick={props.onClick}
      class="border-2 border-dashed border-slate-700/80 hover:border-indigo-500/80 bg-slate-900/40 hover:bg-indigo-950/10 rounded-2xl p-6 text-center cursor-pointer transition-all space-y-2 group"
    >
      <div class="text-indigo-400 flex items-center justify-center group-hover:scale-110 transition-transform">{Icons.folder("w-10 h-10")}</div>
      <div class="text-xs font-bold text-slate-200">Click to select or drag &amp; drop a <span class="text-indigo-400">host.json</span> file</div>
      <div class="text-[11px] text-slate-500">Accepts Uploader Plus host configuration exports (.json)</div>
    </div>
  );
}

function ImportFileDropzone(): JSX.Element {
  let fileInputRef: HTMLInputElement | undefined;
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.[0]) handleImportFile(e.dataTransfer.files[0]);
  };
  return (
    <div>
      <input
        type="file"
        ref={fileInputRef}
        accept=".json,application/json"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file) handleImportFile(file);
          e.currentTarget.value = "";
        }}
        class="hidden"
      />
      <DropzoneBox onClick={() => fileInputRef?.click()} onDrop={onDrop} />
    </div>
  );
}

function ImportPasteArea(): JSX.Element {
  return (
    <div>
      <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Raw JSON Content</label>
      <textarea
        rows={5}
        placeholder='Paste host.json content here e.g. { "ftp": { ... }, "doodstream": { ... } }'
        value={importRawJSONSignal.value}
        onInput={(e) => parseImportJSON(e.currentTarget.value)}
        class="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs font-mono focus:border-indigo-500 outline-none placeholder:text-slate-600 resize-y"
      />
    </div>
  );
}

export function ImportSourceTabs(props: { activeTab: "file" | "paste"; onChange: (tab: "file" | "paste") => void }): JSX.Element {
  return (
    <>
      <ImportTabButtons activeTab={props.activeTab} onChange={props.onChange} />
      <Show when={props.activeTab === "file"} fallback={<ImportPasteArea />}>
        <ImportFileDropzone />
      </Show>
    </>
  );
}
