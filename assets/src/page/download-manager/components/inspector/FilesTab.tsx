import { For, Show, type JSX } from "solid-js";
import { handleSetFilePriority } from "../../signals";
import { formatBytes } from "../../helpers";

export interface TorrentFileInfo {
  index: number;
  name: string;
  size?: number;
  length?: number;
  completed?: number;
  bytesCompleted?: number;
  progress?: number;
  priority: string | number;
}

function normalizeTorrentPriority(priority?: string | number | null): "skip" | "normal" | "high" {
  const val = String(priority ?? "normal").toLowerCase().trim();
  if (val === "skip" || val === "none" || val === "0") return "skip";
  if (val === "high" || val === "max" || val === "2") return "high";
  return "normal";
}

interface FilesTabProps {
  taskId: string;
  files: TorrentFileInfo[];
  onRefreshDetails: (taskId: string) => Promise<void>;
}

export function FilesTab(props: FilesTabProps): JSX.Element {
  return (
    <div class="space-y-2.5">
      <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
        Torrent Content ({props.files ? props.files.length : 0} files)
      </div>
      <Show when={!props.files || props.files.length === 0}>
        <div class="text-xs text-slate-500 font-mono text-center py-8">
          Fetching torrent file tree metadata...
        </div>
      </Show>
      <div class="space-y-2 max-h-[60vh] overflow-y-auto pr-1 scrollbar-thin">
        <For each={props.files || []}>
          {(file) => {
            const fileSize = () => file.size ?? file.length ?? 0;
            const fileDone = () => file.completed ?? file.bytesCompleted ?? 0;
            const fProgress = () => {
              if (typeof file.progress === "number" && isFinite(file.progress)) {
                return Math.min(100, Math.max(0, file.progress));
              }
              const size = fileSize();
              return size > 0 ? Math.min(100, (fileDone() / size) * 100) : 0;
            };
            const priorityVal = () => normalizeTorrentPriority(file.priority);
            return (
              <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="text-xs font-semibold text-slate-200 truncate" title={file.name}>
                      {file.name}
                    </div>
                    <div class="text-[10px] font-mono text-slate-400 mt-0.5">
                      {formatBytes(fileDone())} / {formatBytes(fileSize())} ({fProgress().toFixed(1)}%)
                    </div>
                  </div>
                  <select
                    value={priorityVal()}
                    onChange={(e) => {
                      const nextPrio = e.currentTarget.value;
                      const taskId = props.taskId;
                      void (async () => {
                        const ok = await handleSetFilePriority(taskId, file.index, nextPrio);
                        if (ok) {
                          await props.onRefreshDetails(taskId);
                        }
                      })();
                    }}
                    class="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-300 outline-none"
                  >
                    <option value="high">High</option>
                    <option value="normal">Normal</option>
                    <option value="skip">Do Not Download</option>
                  </select>
                </div>
                <div class="h-1 bg-slate-950 rounded-full overflow-hidden">
                  <div
                    class="h-full bg-gradient-to-r from-purple-500 to-emerald-500 transition-all duration-300"
                    style={{ width: `${fProgress()}%` }}
                  />
                </div>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
}
