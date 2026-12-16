import type { JSX } from "solid-js";
import type { FolderSyncController } from "./useFolderSync";
import {
  CreateEmptyToggle,
  PolicyGlobsRow,
  PolicyModeRow,
  PolicyNumericRow,
} from "./PolicyOptionFields";

export function PolicyOptionsSection(props: { ctrl: FolderSyncController }): JSX.Element {
  return (
    <>
      <PolicyModeRow ctrl={props.ctrl} />
      <PolicyNumericRow ctrl={props.ctrl} />
      <PolicyGlobsRow ctrl={props.ctrl} />
      <CreateEmptyToggle ctrl={props.ctrl} />
    </>
  );
}
