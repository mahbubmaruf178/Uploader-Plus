import { For, Show, createEffect, createMemo, createSignal, onCleanup, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { batch } from "@/lib/signal";
import ws from "@/lib/ws";
import { getHostProviders, getHostMeta, formatBytes } from "../helpers";
import { fileStore, actions } from "../signals";
import { setSharedClipboard } from "@/page/video-file-manager/signals";

interface RemoteFolderOption {
  id: string;
  name: string;
}

export default function HostUploadModal(): JSX.Element {
  let logEndRef: HTMLDivElement | undefined;
  const [availableFolders, setAvailableFolders] = createSignal<RemoteFolderOption[]>([]);
  const [loadingFolders, setLoadingFolders] = createSignal(false);
  const [copied, setCopied] = createSignal(false);

  const modal = () => fileStore.hostUploadModal.value;
  const logs = () => fileStore.uploadLogs.value;
  const progress = () => fileStore.activeUploadProgress.value;
  const isUploading = () => fileStore.isUploadingHost.value;
  const result = () => fileStore.uploadResult.value;
  const error = () => fileStore.uploadError.value;

  createEffect(() => {
    const m = modal();
    void logs();
    if (!m.open || !m.item) return;
    queueMicrotask(() => {
      logEndRef?.scrollIntoView({ behavior: "smooth" });
    });
  });

  createEffect(() => {
    const m = modal();
    const { open, item, hostname, accountTitle } = m;
    setAvailableFolders([]);
    if (!open || !item || hostname === "all" || !hostname) {
      setLoadingFolders(false);
      return;
    }
    let cancelled = false;
    setLoadingFolders(true);
    const handler = (data: any) => {
      if (cancelled) return;
      setLoadingFolders(false);
      if (data && data.status === "ok") {
        if (Array.isArray(data.list)) {
          setAvailableFolders(
            data.list
              .filter((f: any) => f?.type === "folder")
              .map((f: any) => ({
                id: String(f.fld_id ?? f.id ?? f.code ?? ""),
                name: f.name || f.title || "Folder",
              }))
              .filter((f: RemoteFolderOption) => Boolean(f.id))
          );
        } else if (Array.isArray(data.data?.result?.folders)) {
          setAvailableFolders(
            data.data.result.folders.map((f: any) => ({
              id: String(f.fld_id ?? f.id ?? f.code ?? ""),
              name: f.name || f.title || "Folder",
            }))
          );
        } else {
          setAvailableFolders([]);
        }
      } else {
        setAvailableFolders([]);
      }
    };
    ws.on(`host/${hostname}-files`, handler);
    ws.send(`host/${hostname}-files`, {
      title: accountTitle || "",
      folder_id: "",
      no_cache: false,
    });
    onCleanup(() => {
      cancelled = true;
      ws.off(`host/${hostname}-files`, handler);
    });
  });

  const hostMeta = createMemo(() => getHostMeta(modal().hostname));
  const providerAccounts = createMemo(
    () => fileStore.hostConfigs.value?.[modal().hostname]?.upload || []
  );
  const selectableProviders = createMemo(() =>
    fileStore.configuredProviders.value.length > 0
      ? fileStore.configuredProviders.value
      : getHostProviders()
  );

  const copyToClipboard = (text: string) => {
    if (!text) return;
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleHostChange = (e: Event & { currentTarget: HTMLSelectElement }) => {
    const newHost = e.currentTarget.value;
    const newMeta = getHostMeta(newHost);
    const accounts = fileStore.hostConfigs.value?.[newHost]?.upload || [];
    const defaultAcc = accounts[0]?.title || "";
    const now = new Date().toLocaleTimeString();
    setAvailableFolders([]);
    batch(() => {
      fileStore.hostUploadModal.value = {
        ...fileStore.hostUploadModal.value,
        hostname: newHost,
        accountTitle: defaultAcc,
        folderID: "",
      };
      actions.appendUploadLogs(
        `[${now}] [CONFIG] Changed target host to ${newMeta.label.toUpperCase()}${
          defaultAcc ? ` (${defaultAcc})` : ""
        }`
      );
    });
  };

  const handleAccountChange = (e: Event & { currentTarget: HTMLSelectElement }) => {
    const newAcc = e.currentTarget.value;
    const now = new Date().toLocaleTimeString();
    setAvailableFolders([]);
    batch(() => {
      fileStore.hostUploadModal.value = {
        ...fileStore.hostUploadModal.value,
        accountTitle: newAcc,
        folderID: "",
      };
      actions.appendUploadLogs(`[${now}] [CONFIG] Selected account: ${newAcc || "Default"}`);
    });
  };

  const handleFolderChange = (val: string) => {
    fileStore.hostUploadModal.value = {
      ...fileStore.hostUploadModal.value,
      folderID: val,
    };
  };

  const handleCopyForCloudPaste = () => {
    const m = modal();
    if (!m.item) return;
    setSharedClipboard({
      mode: "copy",
      srcHostname: "local",
      srcAccountTitle: "Local Disk",
      fileId: m.filePath || m.item.path,
      fileName: m.item.name,
      fileSize: m.item.size,
      item: m.item,
    });
    actions.closeHostUpload();
    actions.showToast(
      `Copied "${m.item.name}" — Open Cloud Files and click Paste into any folder!`,
      "success"
    );
  };

  return (
    <Show when={modal().open && modal().item ? modal().item : null}>
      {(item) => (
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div class="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden max-w-2xl w-full flex flex-col max-h-[90vh]">
            {/* Header */}
            <div class="px-6 py-4 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between">
              <div class="flex items-center gap-3">
                <span class="text-2xl inline-flex items-center text-indigo-400">
                  {typeof hostMeta().icon === "function" ? hostMeta().icon("w-6 h-6") : null}
                </span>
                <div>
                  <h3 class="font-bold text-slate-100 text-base">Upload to {hostMeta().label}</h3>
                  <p class="text-xs text-slate-400 truncate max-w-md" title={item().name}>
                    {item().name} ({formatBytes(item().size)})
                  </p>
                </div>
              </div>
              <button
                onClick={actions.closeHostUpload}
                class="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-700/50 transition-colors cursor-pointer"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Content Body */}
            <div class="p-6 space-y-5 overflow-y-auto flex-1 thin-scroll">
              {/* Host & Account Selection */}
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-800/50 p-3 rounded-xl border border-slate-750">
                <div class="space-y-1">
                  <label class="text-[11px] font-semibold text-slate-400 block">Host Provider</label>
                  <select
                    value={modal().hostname}
                    onChange={handleHostChange}
                    disabled={isUploading()}
                    class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 outline-none cursor-pointer font-medium"
                  >
                    <For each={selectableProviders()}>
                      {(p) => (
                        <option value={p.id} selected={modal().hostname === p.id}>
                          {p.label}
                        </option>
                      )}
                    </For>
                    <option value="all" selected={modal().hostname === "all"}>
                      All Configured Hosts
                    </option>
                  </select>
                </div>

                <Show
                  when={modal().hostname !== "all"}
                  fallback={
                    <div class="space-y-1 flex flex-col justify-end">
                      <div class="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 font-medium">
                        Uploads to all configured host accounts in parallel
                      </div>
                    </div>
                  }
                >
                  <div class="space-y-1">
                    <label class="text-[11px] font-semibold text-slate-400 block">Account</label>
                    <select
                      value={modal().accountTitle || ""}
                      onChange={handleAccountChange}
                      disabled={isUploading()}
                      class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 outline-none cursor-pointer font-medium"
                    >
                      <Show
                        when={providerAccounts().length > 0}
                        fallback={<option value="">Default Account</option>}
                      >
                        <For each={providerAccounts()}>
                          {(acc, i) => (
                            <option
                              value={acc.title || ""}
                              selected={(modal().accountTitle || "") === (acc.title || "")}
                            >
                              {acc.title || `Account #${i() + 1}`}
                            </option>
                          )}
                        </For>
                      </Show>
                    </select>
                  </div>
                </Show>
              </div>

              {/* Destination Folder Selection */}
              <Show when={modal().hostname !== "all"}>
                <div class="bg-slate-800/50 p-3 rounded-xl border border-slate-750 space-y-2">
                  <div class="flex items-center justify-between">
                    <label class="text-[11px] font-semibold text-slate-400 block">
                      Destination Folder
                    </label>
                    <span class="text-[10px] font-mono text-slate-400">
                      {loadingFolders()
                        ? "Scanning folders..."
                        : availableFolders().length > 0
                          ? `${availableFolders().length} folder(s) found`
                          : "Root folder (/)"}
                    </span>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Show when={availableFolders().length > 0}>
                      <select
                        value={modal().folderID || ""}
                        onChange={(e) => handleFolderChange(e.currentTarget.value)}
                        disabled={isUploading() || loadingFolders()}
                        class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 outline-none cursor-pointer font-medium"
                      >
                        <option value="" selected={(modal().folderID || "") === ""}>
                          Root Directory (/)
                        </option>
                        <For each={availableFolders()}>
                          {(f) => (
                            <option value={f.id} selected={(modal().folderID || "") === f.id}>
                              {f.name}
                            </option>
                          )}
                        </For>
                      </select>
                    </Show>

                    <div class={availableFolders().length > 0 ? "" : "sm:col-span-2"}>
                      <input
                        type="text"
                        placeholder="Or enter custom Folder ID / Code / Path"
                        value={modal().folderID || ""}
                        onInput={(e) => handleFolderChange(e.currentTarget.value)}
                        disabled={isUploading()}
                        class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 outline-none font-mono"
                      />
                    </div>
                  </div>
                  <p class="text-[10px] text-slate-500">
                    Pick a folder from the dropdown, enter a folder ID, or leave blank to upload to
                    the root directory.
                  </p>
                </div>
              </Show>

              {/* Progress Section */}
              <Show when={progress()}>
                {(prog) => (
                  <div class="bg-slate-950/60 border border-slate-800 p-4 rounded-xl space-y-2">
                    <div class="flex justify-between text-xs font-semibold">
                      <span class="text-indigo-400">Uploading...</span>
                      <span class="text-slate-300 font-mono">{prog().percent?.toFixed(1)}%</span>
                    </div>
                    <div class="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                      <div
                        class="bg-gradient-to-r from-indigo-500 to-purple-500 h-2.5 rounded-full transition-all duration-300"
                        style={`width:${prog().percent}%`}
                      />
                    </div>
                    <div class="flex justify-between text-[11px] font-mono text-slate-400 pt-1">
                      <span>
                        {formatBytes(prog().uploaded)} / {formatBytes(prog().total)}
                      </span>
                      <span>{prog().speed ? `${formatBytes(prog().speed)}/s` : "--"}</span>
                    </div>
                  </div>
                )}
              </Show>

              {/* Result Section (On Completion) */}
              <Show when={result()}>
                {(res) => {
                  const linkText = () =>
                    res().url || res().formattedUrl || res().filecode || "";
                  return (
                    <div class="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-xl space-y-3">
                      <div class="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                        <span>Upload Complete! Video Watch Link:</span>
                      </div>
                      <div class="flex items-center gap-2">
                        <input
                          type="text"
                          readonly
                          value={linkText()}
                          class="flex-1 bg-slate-950 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-emerald-300 font-mono focus:outline-none"
                        />
                        <button
                          onClick={() => copyToClipboard(linkText())}
                          class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors shrink-0 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Show when={copied()} fallback="Copy Link">
                            <span class="inline-flex items-center gap-1">
                              {Icons.check("w-3.5 h-3.5")} Copied!
                            </span>
                          </Show>
                        </button>
                      </div>
                    </div>
                  );
                }}
              </Show>

              {/* Error Alert */}
              <Show when={error()}>
                <div class="bg-rose-500/10 border border-rose-500/30 p-4 rounded-xl flex items-center gap-3 text-rose-400 text-xs font-semibold">
                  <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <span>{error()}</span>
                </div>
              </Show>

              {/* Live Terminal Log Box */}
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <span>Real-Time Logs</span>
                  <span class="text-indigo-400 font-mono">{logs().length} events</span>
                </div>
                <div class="bg-slate-950 border border-slate-800 rounded-xl p-3.5 font-mono text-xs text-slate-300 h-44 overflow-y-auto space-y-1 thin-scroll select-text">
                  <For each={logs()}>
                    {(log) => {
                      let colorClass = "text-slate-300";
                      if (log.includes("[ERROR]")) colorClass = "text-rose-400 font-bold";
                      else if (log.includes("[SUCCESS]") || log.includes("[LINK]"))
                        colorClass = "text-emerald-400 font-bold";
                      else if (log.includes("[START]") || log.includes("[INIT]"))
                        colorClass = "text-sky-400";
                      else if (log.includes("[PROGRESS]")) colorClass = "text-indigo-300";

                      return <div class={colorClass}>{log}</div>;
                    }}
                  </For>
                  <div ref={logEndRef} />
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div class="px-6 py-4 bg-slate-800/80 border-t border-slate-700 flex items-center justify-between gap-3">
              <Show when={!result()} fallback={<div />}>
                <button
                  onClick={handleCopyForCloudPaste}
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
                  {result() ? "Close" : "Cancel"}
                </button>

                <Show when={!result()}>
                  <button
                    onClick={actions.startHostUpload}
                    disabled={isUploading()}
                    class="px-5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Show
                      when={isUploading()}
                      fallback={
                        <>
                          {Icons.cloudUpload("w-3.5 h-3.5")}
                          <span>Start Upload</span>
                        </>
                      }
                    >
                      <div class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Uploading...</span>
                    </Show>
                  </button>
                </Show>
              </div>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
