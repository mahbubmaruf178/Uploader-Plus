import type { JSX } from "solid-js";
import {
  directFileNameSignal,
  directUrlSignal,
  targetAccountTitleSignal,
  targetFolderIdSignal,
} from "../../signals";

function DirectUrlSourceInput(): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
        Direct HTTP / HTTPS Source URL
      </label>
      <input
        type="url"
        value={directUrlSignal.value}
        onInput={(e) => {
          directUrlSignal.value = e.currentTarget.value;
        }}
        placeholder="https://example.com/path/video.mp4"
        class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-indigo-500"
      />
      <p class="text-[11px] text-slate-400 mt-1">
        Streams directly into cloud storage via an in-memory pipe without consuming local disk space on
        Google Drive, OneDrive, R2, S3, Storj, Dropbox, Streamtape, and VOE.
      </p>
    </div>
  );
}

function LabeledTextInput(props: {
  label: string;
  value: string;
  placeholder: string;
  onInput: (val: string) => void;
}): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        {props.label}
      </label>
      <input
        type="text"
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        placeholder={props.placeholder}
        class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-indigo-500"
      />
    </div>
  );
}

function DirectUrlOptionalGrid(): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <LabeledTextInput
        label="Custom Filename (Optional)"
        value={directFileNameSignal.value}
        placeholder="Auto-detected from URL"
        onInput={(v) => { directFileNameSignal.value = v; }}
      />
      <LabeledTextInput
        label="Account Title (Optional)"
        value={targetAccountTitleSignal.value}
        placeholder="Default configured account"
        onInput={(v) => { targetAccountTitleSignal.value = v; }}
      />
    </div>
  );
}

export function DirectUrlFields(): JSX.Element {
  return (
    <div class="space-y-3">
      <DirectUrlSourceInput />
      <DirectUrlOptionalGrid />
      <div>
        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
          Destination Folder ID / Path (Optional)
        </label>
        <input
          type="text"
          value={targetFolderIdSignal.value}
          onInput={(e) => {
            targetFolderIdSignal.value = e.currentTarget.value;
          }}
          placeholder="Leave empty for root folder"
          class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>
  );
}
