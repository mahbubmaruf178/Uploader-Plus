import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { copyVideoUrl } from "./uploadModalHelpers";

export function UploadErrorBanner(props: { error: string | null }): JSX.Element {
  return (
    <Show when={props.error}>
      <div style="background:rgba(244,63,94,0.1);border:1px solid rgba(244,63,94,0.3);color:#fda4af;padding:12px;border-radius:10px;font-size:12px;display:flex;align-items:center;gap:8px;">
        <span style="display:inline-flex;color:#fb7185;">{Icons.alertTriangle("w-4 h-4")}</span>{" "}
        <span>{props.error}</span>
      </div>
    </Show>
  );
}

export function UploadSuccessBanner(props: {
  result: Record<string, any> | null;
  videoUrl: string;
}): JSX.Element {
  return (
    <Show when={props.result}>
      <div style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);color:#6ee7b7;padding:14px;border-radius:12px;font-size:12px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;gap:6px;font-weight:700;">
          <span style="display:inline-flex;color:#34d399;">{Icons.checkCircle("w-4 h-4")}</span>
          <span>Upload Successful!</span>
        </div>
        <Show when={props.videoUrl}>
          <div style="display:flex;align-items:center;gap:8px;background:rgba(0,0,0,0.3);padding:8px 12px;border-radius:8px;font-family:monospace;word-break:break-all;">
            <a href={props.videoUrl} target="_blank" style="color:#38bdf8;text-decoration:underline;flex:1;">
              {props.videoUrl}
            </a>
            <button
              onClick={() => copyVideoUrl(props.videoUrl)}
              style="background:#3b82f6;border:none;color:#fff;padding:4px 10px;border-radius:6px;font-size:11px;cursor:pointer;font-weight:600;"
            >
              Copy
            </button>
          </div>
        </Show>
      </div>
    </Show>
  );
}
