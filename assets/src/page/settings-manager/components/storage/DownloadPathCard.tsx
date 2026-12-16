import { Show, createSignal, onCleanup, type JSX } from "solid-js";
import FolderPickerModal from "@/components/FolderPickerModal";
import { Icons } from "@/components/Icons";
import { SettingMeta } from "../../helpers";
import { resolvedDirSignal, updateDraftField } from "../../signals";

function ResolvedDirPreview(): JSX.Element {
  const [copied, setCopied] = createSignal(false);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => {
    if (copyTimer) clearTimeout(copyTimer);
  });
  const handleCopyPath = () => {
    const dir = resolvedDirSignal.value;
    if (!dir) return;
    void navigator.clipboard.writeText(dir);
    setCopied(true);
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div class="pt-2 border-t border-slate-800/60">
      <div class="flex items-center justify-between mb-1">
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Resolved Absolute Disk Location</span>
        <button type="button" onClick={handleCopyPath} class="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer inline-flex items-center gap-1">
          <Show when={copied()} fallback={<span class="flex items-center gap-1">{Icons.copy("w-3.5 h-3.5")} Copy Path</span>}>
            <span class="flex items-center gap-1 text-emerald-400">{Icons.check("w-3.5 h-3.5")} Path Copied</span>
          </Show>
        </button>
      </div>
      <div class="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 font-mono text-[11px] text-emerald-400 break-all select-all">
        {resolvedDirSignal.value || "Resolving directory..."}
      </div>
    </div>
  );
}

function DownloadPathInputRow(props: { downloadPath: string; onBrowse: () => void }): JSX.Element {
  return (
    <div class="flex items-center gap-2">
      <input
        type="text"
        value={props.downloadPath}
        onInput={(e) => updateDraftField("DownloadPath", e.currentTarget.value)}
        onBlur={(e) => {
          if (!e.currentTarget.value.trim()) updateDraftField("DownloadPath", "UploaderPlus");
        }}
        class="flex-1 min-w-0 py-2.5 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
        placeholder="UploaderPlus"
      />
      <button
        type="button"
        onClick={() => props.onBrowse()}
        class="px-3.5 py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-300 hover:text-indigo-200 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0"
      >
        {Icons.folderOpen("w-4 h-4")}
        <span>Browse</span>
      </button>
    </div>
  );
}

export function DownloadPathCard(props: { downloadPath: string }): JSX.Element {
  const [pickerOpen, setPickerOpen] = createSignal(false);
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
        <label class="font-bold text-slate-200 block">Primary Downloads Directory</label>
        <SettingMeta tomlKey="DownloadPath" def="'UploaderPlus'" range="Min: 1 char | Valid OS path" note="Relative to user Downloads or Absolute" />
      </div>
      <p class="text-[11px] text-slate-400 leading-relaxed">
        Local directory where downloaded files and torrents are stored. Relative paths (e.g.{" "}
        <span class="font-mono text-indigo-300">UploaderPlus</span>) resolve inside your user Downloads folder. Absolute paths (e.g.{" "}
        <span class="font-mono text-indigo-300">D:/Downloads</span>) can also be used.
      </p>
      <DownloadPathInputRow downloadPath={props.downloadPath} onBrowse={() => setPickerOpen(true)} />
      <ResolvedDirPreview />
      <FolderPickerModal
        open={pickerOpen()}
        initialPath={resolvedDirSignal.value || props.downloadPath}
        title="Select Path"
        onSelect={(path) => updateDraftField("DownloadPath", path)}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
