import { createMemo, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { getProviderName } from "@/lib/providers";

function UploadHeaderTitle(props: { hostname: string; accountTitle?: string }): JSX.Element {
  const hostName = createMemo(() => getProviderName(props.hostname || "doodstream"));
  return (
    <div>
      <h3 style="font-size:16px;font-weight:700;margin:0;color:#fff;display:flex;align-items:center;gap:8px;">
        <span class="inline-flex items-center gap-1.5">
          {Icons.cloudUpload("w-4 h-4 text-indigo-400")}{" "}
          <span>
            Upload Video to {hostName()}
            {props.accountTitle ? ` · ${props.accountTitle}` : ""}
          </span>
        </span>
      </h3>
      <p style="font-size:11px;color:#94a3b8;margin:2px 0 0 0;">
        Stream local video file directly from server disk
      </p>
    </div>
  );
}

export function UploadModalHeader(props: {
  hostname: string;
  accountTitle?: string;
  onClose: () => void;
}): JSX.Element {
  return (
    <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px;">
      <UploadHeaderTitle hostname={props.hostname} accountTitle={props.accountTitle} />
      <button
        onClick={() => props.onClose()}
        style="background:none;border:none;color:#94a3b8;cursor:pointer;padding:4px;display:inline-flex;align-items:center;"
      >
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}
