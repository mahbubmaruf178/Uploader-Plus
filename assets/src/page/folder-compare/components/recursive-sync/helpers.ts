import type {
  BuildSyncPayloadInput,
  RecursiveSyncAccountOption,
} from "./types";

export const parseGlobs = (raw: string): string[] =>
  raw
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

export function resolveSyncAccounts(
  clouds: RecursiveSyncAccountOption[],
  srcVal: string,
  dstVal: string
) {
  const srcOpt = clouds.find((o) => o.value === srcVal);
  const dstOpt = clouds.find((o) => o.value === dstVal);
  if (
    !srcOpt ||
    srcOpt.source.kind !== "cloud" ||
    !dstOpt ||
    dstOpt.source.kind !== "cloud"
  ) {
    return null;
  }
  return { srcOpt, dstOpt, src: srcOpt.source, dst: dstOpt.source };
}

export function buildSyncPayload(input: BuildSyncPayloadInput) {
  const resolved = resolveSyncAccounts(
    input.cloudAccounts,
    input.srcAccountVal,
    input.dstAccountVal
  );
  if (!resolved) return null;

  const clampedRetries = Math.max(0, Math.min(8, Number(input.maxRetries) || 0));
  const folderId = input.srcFolderId.trim();
  const folderName = input.srcFolderName.trim() || (folderId ? folderId : "Root");
  const dstFolderIdTrim = input.dstFolderId.trim();
  const dstFolderName =
    dstFolderIdTrim && input.dstCurrentFolder.id === dstFolderIdTrim
      ? input.dstCurrentFolder.name || "Root"
      : dstFolderIdTrim || "Root";

  return {
    mode: input.syncMode,
    compare_mode: input.compareMode,
    skip_existing: input.compareMode === "ignore_existing",
    delete_mode: input.deleteMode,
    max_delete: Math.max(0, Number(input.maxDelete) || 0),
    transfers: Math.max(1, Math.min(16, Number(input.transfers) || 4)),
    checkers: Math.max(1, Math.min(16, Number(input.checkers) || 4)),
    max_retries: clampedRetries,
    disable_retries: clampedRetries === 0,
    create_empty_dirs: input.createEmptyDirs,
    include_globs: parseGlobs(input.includeGlobs),
    exclude_globs: parseGlobs(input.excludeGlobs),
    src_hostname: resolved.src.hostname,
    src_title: resolved.src.title,
    src_folder_id: folderId,
    src_folder_name: folderName,
    dst_hostname: resolved.dst.hostname,
    dst_title: resolved.dst.title,
    dst_folder_id: dstFolderIdTrim,
    dst_folder_name: dstFolderName,
    dry_run: input.dryRun,
  };
}
