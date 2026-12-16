import { For, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { resolveItemName } from "../../helpers";
import type { CloudAccountEntry } from "../../signals";
import { SYNC_MODE_OPTIONS, type FolderSyncModalProps } from "./types";
import type { FolderSyncController } from "./useFolderSync";

export function FolderSyncHeader(props: { modalProps: FolderSyncModalProps }): JSX.Element {
  return (
    <div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
          {Icons.refresh("w-5 h-5")}
        </div>
        <div>
          <h2 class="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <span>One-Time Cloud Folder Sync</span>
            <span class="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-[10px] font-mono text-indigo-300">
              1-Time · Smart Sync
            </span>
          </h2>
          <p class="text-[11px] text-slate-400 mt-0.5">
            Source:{" "}
            <strong class="text-slate-200">
              {props.modalProps.srcHostname} ({props.modalProps.srcAccountTitle || "default"})
            </strong>{" "}
            /{" "}
            <span class="font-mono text-indigo-300">
              {resolveItemName(props.modalProps.srcFolder)}
            </span>
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => props.modalProps.onClose()}
        class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
      >
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}

export function DestinationSection(props: {
  accounts: CloudAccountEntry[];
  ctrl: FolderSyncController;
}): JSX.Element {
  return (
    <>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            Destination Account
          </label>
          <select
            value={props.ctrl.selectedAccountKey()}
            onChange={(e) => {
              props.ctrl.setSelectedAccountKey(e.currentTarget.value);
              props.ctrl.setDryRunResult(null);
            }}
            class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"
          >
            <For each={props.accounts}>
              {(acc) => (
                <option value={acc.key} selected={acc.key === props.ctrl.selectedAccountKey()}>
                  {acc.title || acc.label} ({acc.serviceName})
                </option>
              )}
            </For>
          </select>
        </div>

        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            Destination Parent Folder ID (Optional)
          </label>
          <input
            type="text"
            value={props.ctrl.dstFolderId()}
            onInput={(e) => {
              props.ctrl.setDstFolderId(e.currentTarget.value);
              props.ctrl.setDryRunResult(null);
            }}
            placeholder="Root folder (creates subfolder automatically)"
            class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono text-xs outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <For each={SYNC_MODE_OPTIONS}>
          {(opt) => (
            <button
              type="button"
              onClick={() => {
                props.ctrl.setMode(opt.id);
                props.ctrl.setDryRunResult(null);
              }}
              class={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                props.ctrl.mode() === opt.id
                  ? "bg-indigo-600/20 border-indigo-500 text-white shadow-sm"
                  : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700"
              }`}
            >
              <div class="font-bold text-xs">{opt.label}</div>
              <div class="text-[10px] text-slate-400 mt-0.5 leading-snug">{opt.desc}</div>
            </button>
          )}
        </For>
      </div>
    </>
  );
}
