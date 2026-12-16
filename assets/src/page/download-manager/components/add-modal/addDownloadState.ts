import { createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { parseLines } from "../../helpers";
import { showAddModalSignal } from "../../signals";
import type { AddMode, RedownloadPromptState, ResolvedResource } from "./types";

function createSourceInputSignals() {
  const [addMode, setAddMode] = createSignal<AddMode>("http");
  const [urlInput, setUrlInput] = createSignal("");
  const [magnetInput, setMagnetInput] = createSignal("");
  const [customName, setCustomName] = createSignal("");
  const [selectedFiles, setSelectedFiles] = createSignal<File[]>([]);
  const urlLinesCount = createMemo(() => parseLines(urlInput()).length);
  const magnetLinesCount = createMemo(() => parseLines(magnetInput()).length);
  return {
    addMode, setAddMode, urlInput, setUrlInput, magnetInput, setMagnetInput,
    customName, setCustomName, selectedFiles, setSelectedFiles,
    urlLinesCount, magnetLinesCount,
  };
}

function createHeaderAndOptionSignals() {
  const [connections, setConnections] = createSignal(8);
  const [deleteAfterUpload, setDeleteAfterUpload] = createSignal(false);
  const [showAdvancedHeaders, setShowAdvancedHeaders] = createSignal(false);
  const [refererHeader, setRefererHeader] = createSignal("");
  const [cookieHeader, setCookieHeader] = createSignal("");
  const [userAgentHeader, setUserAgentHeader] = createSignal("");
  return {
    connections, setConnections, deleteAfterUpload, setDeleteAfterUpload,
    showAdvancedHeaders, setShowAdvancedHeaders, refererHeader, setRefererHeader,
    cookieHeader, setCookieHeader, userAgentHeader, setUserAgentHeader,
  };
}

function createAsyncStatusSignals() {
  const [resolvedList, setResolvedList] = createSignal<ResolvedResource[]>([]);
  const [resolvingUrl, setResolvingUrl] = createSignal(false);
  const [syncingTrackers, setSyncingTrackers] = createSignal(false);
  const [trackerCount, setTrackerCount] = createSignal(16);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [redownloadPrompt, setRedownloadPrompt] = createSignal<RedownloadPromptState | null>(null);
  return {
    resolvedList, setResolvedList, resolvingUrl, setResolvingUrl,
    syncingTrackers, setSyncingTrackers, trackerCount, setTrackerCount,
    loading, setLoading, error, setError, redownloadPrompt, setRedownloadPrompt,
  };
}

export function useModalBodyLock(): void {
  onMount(() => {
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    onCleanup(() => {
      document.body.style.overflow = orig;
    });
  });
}

export function createAddDownloadState() {
  const inputs = createSourceInputSignals();
  const options = createHeaderAndOptionSignals();
  const status = createAsyncStatusSignals();
  let isSubmitting = false;

  return {
    ...inputs,
    ...options,
    ...status,
    getSubmitting: () => isSubmitting,
    setSubmitting: (v: boolean) => { isSubmitting = v; },
    closeModal: () => { showAddModalSignal.value = false; },
  };
}

export type AddDownloadState = ReturnType<typeof createAddDownloadState>;
