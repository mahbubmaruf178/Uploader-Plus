import { Show, type JSX } from "solid-js";

export function UploadModalFooter(props: {
  uploading: boolean;
  hasResult: boolean;
  onClose: () => void;
  onStart: () => void;
}): JSX.Element {
  return (
    <div style="display:flex;gap:10px;justify-content:flex-end;padding-top:8px;border-top:1px solid #1e293b;">
      <button
        onClick={() => props.onClose()}
        disabled={props.uploading}
        style="padding:10px 18px;background:#1e293b;border:none;border-radius:10px;color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer;"
      >
        {props.hasResult ? "Close" : "Cancel"}
      </button>
      <Show when={!props.hasResult}>
        <button
          onClick={() => props.onStart()}
          disabled={props.uploading}
          style={`padding:10px 22px;background:#4f46e5;border:none;border-radius:10px;color:#fff;font-size:12px;font-weight:700;cursor:pointer;opacity:${props.uploading ? 0.6 : 1};`}
        >
          {props.uploading ? "Uploading..." : "Start Video Upload"}
        </button>
      </Show>
    </div>
  );
}
