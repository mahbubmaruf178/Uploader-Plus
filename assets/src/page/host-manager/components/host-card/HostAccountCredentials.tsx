import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { HostAccount } from "@/types/app";

const S3_FAMILY = new Set(["s3", "cloudflare_r2", "storj"]);

function PlainFieldRow(props: { label: string; value?: string; maxW?: string }): JSX.Element {
  return (
    <Show when={props.value}>
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500 text-[10px] uppercase font-bold">{props.label}</span>
        <span class={`text-slate-300 truncate ${props.maxW || "max-w-[180px]"}`} title={props.value}>
          {props.value}
        </span>
      </div>
    </Show>
  );
}

function SecretFieldRow(props: {
  label: string;
  value?: string;
  visible: boolean;
  maskLen: number;
  titlePrefix: string;
  onToggle: () => void;
}): JSX.Element {
  return (
    <Show when={props.value && String(props.value).trim().length > 0}>
      <div class="flex items-center justify-between gap-2">
        <span class="text-slate-500 text-[10px] uppercase font-bold">{props.label}</span>
        <div class="flex items-center gap-1.5 overflow-hidden">
          <span class="text-slate-300 truncate max-w-[160px]">
            {props.visible ? props.value : "•".repeat(props.maskLen)}
          </span>
          <button
            type="button"
            onClick={props.onToggle}
            class="text-slate-500 hover:text-slate-300 transition-colors p-0.5 cursor-pointer"
            title={props.visible ? `Hide ${props.titlePrefix}` : `Show ${props.titlePrefix}`}
          >
            {props.visible ? Icons.eyeOff("w-3.5 h-3.5") : Icons.eye("w-3.5 h-3.5")}
          </button>
        </div>
      </div>
    </Show>
  );
}

export function HostAccountCredentials(props: {
  serviceKey: string;
  account: HostAccount;
  visible: boolean;
  onToggle: () => void;
}): JSX.Element {
  const isS3 = () => S3_FAMILY.has(props.serviceKey);
  const keyMaskLen = () => Math.min((props.account.api_key || "").length || 16, 20);
  const passMaskLen = () => Math.min((props.account.pass || "").length || 12, 16);

  return (
    <div class="space-y-2 bg-slate-900/60 p-3 rounded-lg border border-slate-800 text-xs font-mono">
      <PlainFieldRow label={isS3() ? "Endpoint:" : "Host:"} value={props.account.host} maxW="max-w-[200px]" />
      <SecretFieldRow label={isS3() ? "Access Key:" : "API Key:"} value={props.account.api_key} visible={props.visible} maskLen={keyMaskLen()} titlePrefix="Key" onToggle={props.onToggle} />
      <PlainFieldRow label="Email:" value={props.account.email} />
      <PlainFieldRow label="User:" value={props.account.username} />
      <SecretFieldRow label={isS3() ? "Secret Key:" : "Pass:"} value={props.account.pass} visible={props.visible} maskLen={passMaskLen()} titlePrefix="Pass" onToggle={props.onToggle} />
      <SecretFieldRow label="Refresh Token:" value={props.account.refresh_token} visible={props.visible} maskLen={16} titlePrefix="Refresh Token" onToggle={props.onToggle} />
      <SecretFieldRow label="Cookie:" value={props.account.cookie} visible={props.visible} maskLen={16} titlePrefix="Cookie" onToggle={props.onToggle} />
      <PlainFieldRow label="Share ID:" value={props.account.share_id} />
      <Show when={props.serviceKey === "s3"}>
        <PlainFieldRow label="Location / Region:" value={props.account.two_fa} />
      </Show>
      <PlainFieldRow label={isS3() ? "Bucket / Prefix:" : "Root Folder:"} value={props.account.root_folder_id} />
    </div>
  );
}
