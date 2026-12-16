import { For, Show, type JSX } from "solid-js";
import type { TaskRunnerController } from "../useTaskRunner";
import { RemoteFolderPicker } from "./RemoteFolderPicker";

interface TaskSourceSectionProps {
  runner: TaskRunnerController;
}

export function TaskSourceSection(props: TaskSourceSectionProps): JSX.Element {
  return (
    <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
      <div class="font-bold text-indigo-300 uppercase text-[10px] tracking-wider">
        Source Cloud Folder
      </div>
      <select
        value={props.runner.srcAccountKey()}
        onChange={(e) => props.runner.selectSrcAccount(e.currentTarget.value)}
        class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
      >
        <For each={props.runner.srcAccountOptions()}>
          {(a) => (
            <option value={a.key} selected={a.key === props.runner.srcAccountKey()}>
              {a.label}
            </option>
          )}
        </For>
      </select>

      <div class="flex items-center gap-2">
        <input
          type="text"
          value={props.runner.srcFolderId()}
          onInput={(e) => props.runner.setSrcFolderId(e.currentTarget.value)}
          placeholder="Source Folder ID (empty = root)"
          class="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-white"
        />
        <button
          type="button"
          onClick={() => void props.runner.loadSourceFolders(props.runner.srcFolderId().trim(), [])}
          disabled={props.runner.browsingSrcFolders()}
          class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 font-bold shrink-0 cursor-pointer"
        >
          {props.runner.browsingSrcFolders() ? "Loading..." : "Pick Folder"}
        </button>
      </div>

      <Show when={props.runner.showSrcPicker()}>
        <RemoteFolderPicker
          loading={props.runner.browsingSrcFolders()}
          stack={props.runner.srcPickerStack()}
          folders={props.runner.srcFolders()}
          onNavigate={(folderId, nextStack) =>
            void props.runner.loadSourceFolders(folderId, nextStack)
          }
          onSelect={(f) => {
            props.runner.setSrcFolderId(f.id);
            props.runner.setSrcFolderName(f.name);
            props.runner.setShowSrcPicker(false);
          }}
          onClose={() => props.runner.setShowSrcPicker(false)}
        />
      </Show>

      <input
        type="text"
        value={props.runner.srcFolderName()}
        onInput={(e) => props.runner.setSrcFolderName(e.currentTarget.value)}
        placeholder="Subfolder Name to create on destination (optional)"
        class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
      />
    </div>
  );
}
