import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes, formatSpeed } from "../../helpers";
import type { LocalFileEntry, UploadProgressState } from "./types";

const INPUT_STYLE =
  "width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none;";
const LABEL_STYLE =
  "display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;";

function LocalFileDropdown(props: {
  files: LocalFileEntry[];
  value: string;
  disabled: boolean;
  onChange: (val: string) => void;
}): JSX.Element {
  return (
    <select
      value={props.value}
      onChange={(e) => props.onChange(e.currentTarget.value)}
      disabled={props.disabled}
      style={`${INPUT_STYLE}margin-bottom:8px;`}
    >
      <For each={props.files}>
        {(f) => <option value={f.path} selected={props.value === f.path}>{f.name} ({formatBytes(f.size)})</option>}
      </For>
    </select>
  );
}

export function LocalFileSelector(props: {
  files: LocalFileEntry[];
  value: string;
  disabled: boolean;
  onChange: (val: string) => void;
}): JSX.Element {
  return (
    <div>
      <label style={LABEL_STYLE}>Select Local Video File ({props.files.length} found)</label>
      <Show when={props.files.length > 0}>
        <LocalFileDropdown files={props.files} value={props.value} disabled={props.disabled} onChange={props.onChange} />
      </Show>
      <input
        type="text"
        value={props.value}
        onInput={(e) => props.onChange(e.currentTarget.value)}
        disabled={props.disabled}
        placeholder="Or enter file path e.g. downloads/sample-video.mp4"
        style={INPUT_STYLE}
      />
    </div>
  );
}

export function FolderIdInput(props: {
  value: string;
  disabled: boolean;
  onChange: (val: string) => void;
}): JSX.Element {
  return (
    <div>
      <label style={LABEL_STYLE}>Remote Folder ID (Optional)</label>
      <input
        type="text"
        value={props.value}
        onInput={(e) => props.onChange(e.currentTarget.value)}
        disabled={props.disabled}
        placeholder="Root directory (or enter folder ID)"
        style={INPUT_STYLE}
      />
    </div>
  );
}

export function UploadProgressBox(props: {
  hostname: string;
  progress: UploadProgressState;
}): JSX.Element {
  return (
    <div style="background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600;">
        <span style="color:#818cf8;display:flex;align-items:center;gap:6px;">
          <span class="inline-flex text-amber-400">{Icons.zap("w-3.5 h-3.5")}</span>
          <span>Streaming to {props.hostname}...</span>
        </span>
        <span style="color:#10b981;font-family:monospace;font-weight:700;">
          {(props.progress.percent || 0).toFixed(1)}%
        </span>
      </div>
      <div style="height:8px;background:#1e293b;border-radius:999px;overflow:hidden;">
        <div
          style={`height:100%;width:${props.progress.percent || 0}%;background:linear-gradient(90deg, #6366f1, #a855f7, #10b981);border-radius:999px;transition:width 0.2s;`}
        />
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;font-family:monospace;color:#94a3b8;">
        <span>Speed: <strong style="color:#38bdf8;">{formatSpeed(props.progress.speed) || "0 B/s"}</strong></span>
        <span>Uploaded: <strong style="color:#f1f5f9;">{formatBytes(props.progress.uploaded)} / {formatBytes(props.progress.total)}</strong></span>
      </div>
    </div>
  );
}
