import type { JSX } from "solid-js";

interface SyncOptionsGridProps {
  includeGlobs: string;
  excludeGlobs: string;
  transfers: number;
  checkers: number;
  maxRetries: number;
  maxDelete: number;
  createEmptyDirs: boolean;
  onIncludeChange: (val: string) => void;
  onExcludeChange: (val: string) => void;
  onTransfersChange: (val: number) => void;
  onCheckersChange: (val: number) => void;
  onMaxRetriesChange: (val: number) => void;
  onMaxDeleteChange: (val: number) => void;
  onCreateEmptyDirsChange: (val: boolean) => void;
}

export function SyncOptionsGrid(props: SyncOptionsGridProps): JSX.Element {
  return (
    <>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Include Globs
          </label>
          <input
            type="text"
            value={props.includeGlobs}
            onInput={(e) => props.onIncludeChange(e.currentTarget.value)}
            placeholder="*.mp4, *.mkv (empty = all)"
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Exclude Globs
          </label>
          <input
            type="text"
            value={props.excludeGlobs}
            onInput={(e) => props.onExcludeChange(e.currentTarget.value)}
            placeholder="*.tmp, *.part, .DS_Store"
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Concurrent Transfers (1–16)
          </label>
          <input
            type="number"
            min={1}
            max={16}
            value={props.transfers}
            onInput={(e) => props.onTransfersChange(Number(e.currentTarget.value) || 4)}
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Checkers (1–16)
          </label>
          <input
            type="number"
            min={1}
            max={16}
            value={props.checkers}
            onInput={(e) => props.onCheckersChange(Number(e.currentTarget.value) || 4)}
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Max Retries (0–8)
          </label>
          <input
            type="number"
            min={0}
            max={8}
            value={props.maxRetries}
            onInput={(e) =>
              props.onMaxRetriesChange(Math.max(0, Math.min(8, Number(e.currentTarget.value) || 0)))
            }
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Max Delete (0=∞)
          </label>
          <input
            type="number"
            min={0}
            value={props.maxDelete}
            onInput={(e) =>
              props.onMaxDeleteChange(Math.max(0, Number(e.currentTarget.value) || 0))
            }
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer pb-1.5 select-none">
          <input
            type="checkbox"
            checked={props.createEmptyDirs}
            onChange={(e) => props.onCreateEmptyDirsChange(e.currentTarget.checked)}
            class="accent-indigo-500"
          />
          <span>Mirror empty dirs</span>
        </label>
      </div>
    </>
  );
}
