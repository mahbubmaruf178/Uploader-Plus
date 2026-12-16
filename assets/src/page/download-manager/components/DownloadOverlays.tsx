import { Show, type JSX } from "solid-js";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import {
  contextMenuSignal,
  deleteTargetSignal,
  refreshUrlTaskSignal,
  showAddModalSignal,
  showLimitsModalSignal,
} from "../signals";
import { TaskInspector } from "./TaskInspector";
import { ContextMenu } from "./ContextMenu";
import { AddDownloadModal } from "./AddDownloadModal";
import { LimitsModal } from "./LimitsModal";
import { RefreshUrlModal } from "./RefreshUrlModal";
import { DeleteConfirmModal } from "./DeleteConfirmModal";

function ModalBoundary(props: {
  when: unknown;
  name: string;
  onReset: () => void;
  children: JSX.Element;
}): JSX.Element {
  return (
    <Show when={props.when}>
      <ErrorBoundary name={props.name} variant="inline" onReset={props.onReset}>
        {props.children}
      </ErrorBoundary>
    </Show>
  );
}

export function DownloadOverlays(): JSX.Element {
  return (
    <>
      <ErrorBoundary name="TaskInspector" variant="inline">
        <TaskInspector />
      </ErrorBoundary>
      <Show when={contextMenuSignal.value}>
        <ErrorBoundary name="DownloadContextMenu" variant="silent">
          <ContextMenu />
        </ErrorBoundary>
      </Show>
      <ModalBoundary when={showAddModalSignal.value} name="AddDownloadModal" onReset={() => { showAddModalSignal.value = false; }}>
        <AddDownloadModal />
      </ModalBoundary>
      <ModalBoundary when={showLimitsModalSignal.value} name="LimitsModal" onReset={() => { showLimitsModalSignal.value = false; }}>
        <LimitsModal />
      </ModalBoundary>
      <ModalBoundary when={refreshUrlTaskSignal.value} name="RefreshUrlModal" onReset={() => { refreshUrlTaskSignal.value = null; }}>
        <RefreshUrlModal />
      </ModalBoundary>
      <ModalBoundary when={deleteTargetSignal.value} name="DeleteConfirmModal" onReset={() => { deleteTargetSignal.value = null; }}>
        <DeleteConfirmModal />
      </ModalBoundary>
    </>
  );
}
