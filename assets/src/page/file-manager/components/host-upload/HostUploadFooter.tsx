import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { actions } from "../../signals";
import { copyItemForCloudPaste } from "./useHostUploadModal";

function StartUploadButton(props: { isUploading: boolean }): JSX.Element {
  return (
    <button
      onClick={actions.startHostUpload}
      disabled={props.isUploading}
      class="px-5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
    >
      <Show
        when={props.isUploading}
        fallback={<>{Icons.cloudUpload("w-3.5 h-3.5")}<span>Start Upload</span></>}
      >
        <div class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
        <span>Uploading...</span>
      </Show>
    </button>
  );
}

export function HostUploadFooter(props: { hasResult: boolean; isUploading: boolean }): JSX.Element {
  return (
    <div class="px-6 py-4 bg-slate-800/80 border-t border-slate-700 flex items-center justify-between gap-3">
      <Show when={!props.hasResult} fallback={<div />}>
        <button
          onClick={copyItemForCloudPaste}
          class="px-3.5 py-2 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-bold rounded-xl border border-indigo-500/30 transition-colors flex items-center gap-1.5 cursor-pointer"
          title="Copy this local file so you can paste it inside any folder in Cloud Files"
        >
          <span class="inline-flex">{Icons.copy("w-3.5 h-3.5")}</span>
          <span>Copy for Cloud Paste</span>
        </button>
      </Show>
      <div class="flex items-center gap-2">
        <button
          onClick={actions.closeHostUpload}
          class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl border border-slate-700 transition-colors cursor-pointer"
        >
          {props.hasResult ? "Close" : "Cancel"}
        </button>
        <Show when={!props.hasResult}>
          <StartUploadButton isUploading={props.isUploading} />
        </Show>
      </div>
    </div>
  );
}
