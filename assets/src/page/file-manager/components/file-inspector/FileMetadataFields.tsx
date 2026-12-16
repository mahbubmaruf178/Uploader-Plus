import type { JSX } from "solid-js";
import { formatBytes } from "../../helpers";
import type { LocalFileEntry } from "../../signals";

function MetadataField(props: { label: string; value: string; valueClass?: string }): JSX.Element {
  return (
    <div>
      <span class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
        {props.label}
      </span>
      <p class={props.valueClass || "text-xs font-bold text-slate-300 font-mono"}>{props.value}</p>
    </div>
  );
}

export function FileMetadataFields(props: { file: LocalFileEntry; ext: string }): JSX.Element {
  return (
    <div class="space-y-3.5">
      <MetadataField
        label="File Name"
        value={props.file.name}
        valueClass="text-xs font-semibold text-slate-200 break-all select-text"
      />
      <div class="grid grid-cols-2 gap-3">
        <MetadataField label="File Size" value={formatBytes(props.file.size)} />
        <MetadataField
          label="Format"
          value={props.ext || "Unknown"}
          valueClass="text-xs font-bold text-slate-300 font-mono uppercase"
        />
      </div>
      <MetadataField
        label="Date Modified"
        value={props.file.date || ""}
        valueClass="text-xs font-semibold text-slate-350 font-mono"
      />
    </div>
  );
}
