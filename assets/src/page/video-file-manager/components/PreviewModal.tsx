import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  resolveItemName,
  resolveItemID,
  resolveItemShareURL,
  formatBytes,
  formatUnixMs,
  type RemoteItem,
} from "../helpers";
import { IconExternal, IconPreview } from "../icons";

export interface PreviewModalProps {
  item: RemoteItem | null;
  hostname: string;
  onClose: () => void;
  onCopyToast?: (msg: string) => void;
}

export default function PreviewModal(props: PreviewModalProps): JSX.Element {
  return (
    <Show when={props.item}>
      {(itemAcc) => {
        const name = () => resolveItemName(itemAcc());
        const id = () => resolveItemID(itemAcc());
        const shareURL = () => resolveItemShareURL(props.hostname, itemAcc());
        const thumb = () => itemAcc().single_img || itemAcc().splash_img || itemAcc().thumb || "";
        const size = () => parseInt(String(itemAcc().size || itemAcc().length || 0), 10);
        const uploaded = () =>
          itemAcc().uploaded || (itemAcc().created_at ? formatUnixMs(itemAcc().created_at) : "—");
        const isHttpURL = () => /^https?:\/\//i.test(shareURL());

        return (
          <div
            style="position:fixed;inset:0;background:rgba(0,0,0,0.75);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px;"
            onClick={() => props.onClose()}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;width:100%;max-width:560px;padding:24px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.7);display:flex;flex-direction:column;gap:16px;"
            >
              <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px;">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                  <span style="color:#818cf8;flex-shrink:0;">
                    <IconPreview />
                  </span>
                  <h3 style="font-size:15px;font-weight:700;margin:0;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    {name()}
                  </h3>
                </div>
                <button
                  onClick={() => props.onClose()}
                  style="background:none;border:none;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center;"
                >
                  {Icons.close("w-4 h-4")}
                </button>
              </div>

              <Show when={thumb()}>
                <div style="border-radius:10px;overflow:hidden;border:1px solid #1e293b;background:#090d16;max-height:240px;display:flex;align-items:center;justify-content:center;">
                  <img
                    src={thumb()}
                    alt={name()}
                    style="width:100%;height:auto;max-height:240px;object-fit:cover;"
                  />
                </div>
              </Show>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;font-size:12px;">
                <div>
                  <div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;">Provider</div>
                  <div style="color:#f1f5f9;font-weight:600;margin-top:2px;">{props.hostname}</div>
                </div>
                <div>
                  <div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;">Size</div>
                  <div style="color:#f1f5f9;font-family:monospace;margin-top:2px;">{formatBytes(size())}</div>
                </div>
                <div>
                  <div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;">
                    File / Folder ID
                  </div>
                  <div style="color:#a5b4fc;font-family:monospace;margin-top:2px;word-break:break-all;">
                    {id() || "—"}
                  </div>
                </div>
                <div>
                  <div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;">Uploaded</div>
                  <div style="color:#f1f5f9;font-family:monospace;margin-top:2px;">{uploaded()}</div>
                </div>
              </div>

              <Show when={shareURL()}>
                <div style="display:flex;align-items:center;gap:8px;background:#090d16;border:1px solid #1e293b;padding:10px 12px;border-radius:10px;font-family:monospace;font-size:12px;">
                  <span style="color:#38bdf8;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    {shareURL()}
                  </span>
                  <button
                    onClick={() => {
                      void navigator.clipboard.writeText(shareURL());
                      if (props.onCopyToast) props.onCopyToast("Copied share link to clipboard");
                    }}
                    style="background:#334155;border:none;color:#f8fafc;padding:5px 10px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;"
                  >
                    Copy
                  </button>
                  <Show when={isHttpURL()}>
                    <a
                      href={shareURL()}
                      target="_blank"
                      rel="noopener noreferrer"
                      style="background:#4f46e5;color:#fff;padding:5px 12px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:4px;"
                    >
                      <span>Open</span>
                      <IconExternal />
                    </a>
                  </Show>
                </div>
              </Show>

              <div style="display:flex;justify-content:flex-end;">
                <button
                  onClick={() => props.onClose()}
                  style="padding:8px 18px;background:#1e293b;border:1px solid #334155;border-radius:8px;color:#e2e8f0;font-size:12px;font-weight:600;cursor:pointer;"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      }}
    </Show>
  );
}
