import { Show, type JSX } from "solid-js";
import { draftSettingsSignal, updateDraftField } from "../signals";
import { DiskSpaceCard } from "./storage/DiskSpaceCard";
import { DownloadPathCard } from "./storage/DownloadPathCard";
import { DuplicateUploadCard } from "./storage/DuplicateUploadCard";
import { SecurityShortcutCard } from "./storage/SecurityShortcutCard";
import { StorageHeader } from "./storage/StorageHeader";
import { StorageToggleCard } from "./storage/StorageToggleCard";

function StorageOptionsRow(props: { autoCreate: boolean; deleteAfter: boolean }): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <StorageToggleCard
        title="Category Subfolders"
        description="Automatically create an isolated subfolder for multi-file downloads."
        checked={props.autoCreate}
        onToggle={(v) => updateDraftField("AutoCreateFolder", v)}
        tomlKey="AutoCreateFolder"
      />
      <StorageToggleCard
        title="Delete After Upload"
        description="Automatically delete local file after AutoMotion completes host upload to free local disk space."
        checked={props.deleteAfter}
        onToggle={(v) => updateDraftField("DeleteAfterUpload", v)}
        tomlKey="DeleteAfterUpload"
        note="Frees disk space"
      />
    </div>
  );
}

export default function StorageSettings(): JSX.Element {
  return (
    <Show when={draftSettingsSignal.value}>
      {(draft) => (
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
          <StorageHeader />
          <div class="space-y-5 text-xs">
            <DownloadPathCard downloadPath={draft().DownloadPath ?? ""} />
            <DiskSpaceCard />
            <StorageOptionsRow
              autoCreate={draft().AutoCreateFolder === true}
              deleteAfter={draft().DeleteAfterUpload === true}
            />
            <DuplicateUploadCard
              value={draft().DuplicateUploadAction || "ask"}
              onChange={(v) => updateDraftField("DuplicateUploadAction", v)}
            />
            <SecurityShortcutCard username={draft().AuthUsername || "admin"} />
          </div>
        </div>
      )}
    </Show>
  );
}
