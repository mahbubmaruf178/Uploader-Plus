import { createAddDownloadState, useModalBodyLock } from "./addDownloadState";
import { createResolveActions } from "./resolveActions";
import { createSubmitActions } from "./submitActions";

export function useAddDownload() {
  const s = createAddDownloadState();
  useModalBodyLock();
  const resolveActions = createResolveActions(s);
  const submitActions = createSubmitActions(s);

  return {
    ...s,
    ...resolveActions,
    ...submitActions,
  };
}

export type AddDownloadController = ReturnType<typeof useAddDownload>;
