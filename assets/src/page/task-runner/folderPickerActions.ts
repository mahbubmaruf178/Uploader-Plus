import { batch } from "solid-js";
import ws from "@/lib/ws";
import type { TaskRunnerState } from "./taskState";
import type { CloudAccountOption, RemoteFolderOption } from "./types";

function extractRemoteFolders(rawList: unknown): RemoteFolderOption[] {
  if (!Array.isArray(rawList)) return [];
  const items: RemoteFolderOption[] = [];
  for (const item of rawList) {
    if (item?.type !== "folder") continue;
    const id = String(item.fld_id ?? item.id ?? item.code ?? "");
    const label = String(item.name || item.title || id);
    if (id) items.push({ id, name: label });
  }
  return items;
}

async function fetchSourceFolders(
  s: TaskRunnerState,
  src: CloudAccountOption,
  targetFolderId?: string,
  nextStack?: RemoteFolderOption[]
): Promise<void> {
  const fldId = targetFolderId !== undefined ? targetFolderId : s.srcFolderId().trim();
  s.setBrowsingSrcFolders(true);
  s.setShowSrcPicker(true);
  try {
    const res = await ws.request(
      `host/${src.hostname}-files`,
      { title: src.title, folder_id: fldId, fld_id: fldId, no_cache: true },
      30000
    );
    if (res?.status !== "ok") return s.notify(res?.message || "Failed to list source folders", "error");
    const items = extractRemoteFolders(res.list);
    batch(() => {
      if (nextStack !== undefined) s.setSrcPickerStack(nextStack);
      s.setSrcFolders(items);
    });
    if (items.length === 0) s.notify("No subfolders found in this folder");
  } catch (err: any) {
    s.notify(err?.message || "Failed to list source folders", "error");
  } finally {
    s.setBrowsingSrcFolders(false);
  }
}

export function createFolderPickerActions(
  s: TaskRunnerState,
  findAccountByKey: (key: string) => CloudAccountOption | undefined
) {
  const loadSourceFolders = async (targetFolderId?: string, nextStack?: RemoteFolderOption[]) => {
    const src = findAccountByKey(s.srcAccountKey());
    if (src) await fetchSourceFolders(s, src, targetFolderId, nextStack);
  };
  return { loadSourceFolders };
}
