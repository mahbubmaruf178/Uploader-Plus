import { Show, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { SettingMeta } from "../../helpers";
import { resolvedDirSignal, updateDraftField } from "../../signals";

function ResolvedDirPreview(): JSX.Element {
  const [copied, setCopied] = createSignal(false);
  const handleCopyPath = () => {
    const dir = resolvedDirSignal.value;
    if (!dir) return;
    void navigator.clipboard.writeText(dir);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div class="pt-2 border-t border-slate-800/60">
      <div class="flex items-center justify-between mb-1">
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
          Resolved Absolute Disk Location
        </span>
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

export function DownloadPathCard(props: { downloadPath: string }): JSX.Element {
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
      <input
        type="text"
        value={props.downloadPath}
        onInput={(e) => updateDraftField("DownloadPath", e.currentTarget.value)}
        onBlur={(e) => {
          if (!e.currentTarget.value.trim()) updateDraftField("DownloadPath", "UploaderPlus");
        }}
        class="w-full py-2.5 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
        placeholder="UploaderPlus"
      />
      <ResolvedDirPreview />
    </div>
  );
}
