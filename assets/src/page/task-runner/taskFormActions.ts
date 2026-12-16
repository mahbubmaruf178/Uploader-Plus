import { batch, createMemo } from "solid-js";
import ws from "@/lib/ws";
import { parseGlobs, resolveAccountSelection } from "./helpers";
import type { TaskRunnerState } from "./taskState";
import type { CloudAccountOption, SyncTask } from "./types";

export function createAccountLookups(s: TaskRunnerState) {
  const srcAccountOptions = createMemo(() => {
    const base = s.accounts();
    const fb = s.fallbackSrcAccount();
    return fb && !base.some((a) => a.key === fb.key) ? [fb, ...base] : base;
  });
  const dstAccountOptions = createMemo(() => {
    const base = s.accounts();
    const fb = s.fallbackDstAccount();
    return fb && !base.some((a) => a.key === fb.key) ? [fb, ...base] : base;
  });
  const findAccountByKey = (key: string): CloudAccountOption | undefined =>
    s.accounts().find((a) => a.key === key) ||
    (s.fallbackSrcAccount()?.key === key ? s.fallbackSrcAccount() || undefined : undefined) ||
    (s.fallbackDstAccount()?.key === key ? s.fallbackDstAccount() || undefined : undefined);

  return { srcAccountOptions, dstAccountOptions, findAccountByKey };
}

function resetScheduleFields(s: TaskRunnerState): void {
  s.setEditingId(null);
  s.setFallbackSrcAccount(null);
  s.setFallbackDstAccount(null);
  s.setName("");
  s.setRunMode("watch");
  s.setIntervalMinutes(15);
  s.setEnabled(true);
  s.setSyncMode("copy");
  s.setCompareMode("size_mtime");
  s.setDeleteMode("never");
  s.setTransfers(4);
  s.setCheckers(4);
  s.setMaxRetries(3);
  s.setMaxDelete(0);
  s.setCreateEmptyDirs(false);
  s.setIncludeGlobs("");
  s.setExcludeGlobs("*.tmp, *.part, .DS_Store");
}

function resetPickerAndDefaultAccounts(s: TaskRunnerState): void {
  s.setSrcFolderId("");
  s.setSrcFolderName("");
  s.setDstFolderId("");
  s.setRunImmediately(true);
  s.setSrcFolders([]);
  s.setSrcPickerStack([]);
  s.setShowSrcPicker(false);
  const list = s.accounts();
  if (!s.srcAccountKey() && list.length > 0) s.setSrcAccountKey(list[0].key);
  if (!s.dstAccountKey() && list.length > 1) s.setDstAccountKey(list[1].key);
  else if (!s.dstAccountKey() && list.length > 0) s.setDstAccountKey(list[0].key);
  s.setShowForm(true);
}

function populateEditScheduleFields(s: TaskRunnerState, t: SyncTask): void {
  s.setEditingId(t.id);
  s.setName(t.name);
  s.setRunMode(t.run_mode === "watch" ? "watch" : "once");
  s.setIntervalMinutes(t.interval_minutes || 15);
  s.setEnabled(t.enabled);
  s.setSyncMode(t.mode || "copy");
  s.setCompareMode(t.compare_mode || "size_mtime");
  s.setDeleteMode(t.delete_mode || "never");
  s.setTransfers(t.transfers || 4);
  s.setCheckers(t.checkers || 4);
  s.setMaxRetries(t.disable_retries ? 0 : t.max_retries ?? 3);
  s.setMaxDelete(Math.max(0, t.max_delete || 0));
  s.setCreateEmptyDirs(Boolean(t.create_empty_dirs));
  s.setIncludeGlobs((t.include_globs || []).join(", "));
  s.setExcludeGlobs((t.exclude_globs || []).join(", "));
}

function populateEditEndpointFields(s: TaskRunnerState, t: SyncTask): void {
  const list = s.accounts();
  const srcSel = resolveAccountSelection(list, t.src_hostname, t.src_title || "");
  const dstSel = resolveAccountSelection(list, t.dst_hostname, t.dst_title || "");
  s.setFallbackSrcAccount(srcSel.fallback);
  s.setSrcAccountKey(srcSel.key);
  s.setFallbackDstAccount(dstSel.fallback);
  s.setDstAccountKey(dstSel.key);
  s.setSrcFolderId(t.src_folder_id || "");
  s.setSrcFolderName(t.src_folder_name || "");
  s.setDstFolderId(t.dst_folder_id || "");
  s.setRunImmediately(false);
  s.setSrcFolders([]);
  s.setSrcPickerStack([]);
  s.setShowSrcPicker(false);
  s.setShowForm(true);
}

function buildTaskPayload(s: TaskRunnerState, src: CloudAccountOption, dst: CloudAccountOption) {
  const retries = Math.max(0, Math.min(8, Number.isNaN(s.maxRetries()) ? 3 : s.maxRetries()));
  return {
    id: s.editingId() || undefined,
    name: s.name().trim(),
    enabled: s.enabled(),
    run_mode: s.runMode(),
    interval_minutes: Math.max(1, Number(s.intervalMinutes()) || 15),
    mode: s.syncMode(),
    compare_mode: s.compareMode(),
    delete_mode: s.syncMode() === "sync" ? s.deleteMode() : "never",
    max_delete: Math.max(0, Number(s.maxDelete()) || 0),
    transfers: Math.max(1, Math.min(16, Number(s.transfers()) || 4)),
    checkers: Math.max(1, Math.min(16, Number(s.checkers()) || 4)),
    max_retries: retries,
    disable_retries: retries === 0,
    create_empty_dirs: s.createEmptyDirs(),
    include_globs: parseGlobs(s.includeGlobs()),
    exclude_globs: parseGlobs(s.excludeGlobs()),
    src_hostname: src.hostname,
    src_title: src.title,
    src_folder_id: s.srcFolderId().trim(),
    src_folder_name: s.srcFolderName().trim(),
    dst_hostname: dst.hostname,
    dst_title: dst.title,
    dst_folder_id: s.dstFolderId().trim(),
    run_immediately: !s.editingId() && s.runImmediately(),
  };
}

function applySavedTask(s: TaskRunnerState, res: any): void {
  batch(() => {
    if (Array.isArray(res.tasks)) s.setTasks(res.tasks);
    s.setShowForm(false);
    s.setEditingId(null);
  });
  s.notify(res.message || "Task saved", res.run_error ? "error" : "ok");
}

function createSaveTaskHandler(
  s: TaskRunnerState,
  findAccountByKey: (key: string) => CloudAccountOption | undefined
) {
  return async (e: SubmitEvent) => {
    e.preventDefault();
    const src = findAccountByKey(s.srcAccountKey());
    const dst = findAccountByKey(s.dstAccountKey());
    if (!src || !dst) return s.notify("Please select both source and destination cloud accounts", "error");
    s.setSaving(true);
    try {
      const endpoint = s.editingId() ? "tasks/update" : "tasks/create";
      const res = await ws.request(endpoint, buildTaskPayload(s, src, dst));
      if (res?.status === "ok") applySavedTask(s, res);
      else s.notify(res?.message || "Failed to save task", "error");
    } catch (err: any) {
      s.notify(err?.message || "Failed to save task", "error");
    } finally {
      s.setSaving(false);
    }
  };
}

function createSelectSrcAccount(s: TaskRunnerState) {
  return (key: string) =>
    batch(() => {
      s.setSrcAccountKey(key);
      s.setSrcFolders([]);
      s.setSrcPickerStack([]);
      s.setShowSrcPicker(false);
    });
}

export function createTaskFormActions(
  s: TaskRunnerState,
  findAccountByKey: (key: string) => CloudAccountOption | undefined
) {
  const openNewForm = () => {
    batch(() => {
      resetScheduleFields(s);
      resetPickerAndDefaultAccounts(s);
    });
    s.scrollFormIntoView();
  };
  const openEditForm = (t: SyncTask) => {
    batch(() => {
      populateEditScheduleFields(s, t);
      populateEditEndpointFields(s, t);
    });
    s.scrollFormIntoView();
  };
  return {
    openNewForm,
    openEditForm,
    closeForm: () => s.setShowForm(false),
    selectSrcAccount: createSelectSrcAccount(s),
    handleSaveTask: createSaveTaskHandler(s, findAccountByKey),
  };
}
