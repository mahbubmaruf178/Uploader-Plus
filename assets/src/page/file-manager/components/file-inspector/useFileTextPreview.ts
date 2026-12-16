import { createEffect, createSignal, onCleanup } from "solid-js";
import ws from "@/lib/ws";
import { isPreviewText } from "../../helpers";

const filemanagerGroup = ws.group("filemanager");

function loadTextFile(
  path: string,
  setText: (v: string) => void,
  setLoading: (v: boolean) => void
): () => void {
  let cancelled = false;
  setLoading(true);
  setText("");
  filemanagerGroup
    .get("read", { path })
    .then((res) => {
      if (cancelled) return;
      const err = res && res.status && res.status !== "ok";
      setText(err ? `Error reading file content: ${res.message || "Read failed"}` : res?.content || "");
    })
    .catch((err: any) => {
      if (!cancelled) setText(`Error reading file content: ${err?.message || err}`);
    })
    .finally(() => {
      if (!cancelled) setLoading(false);
    });
  return () => {
    cancelled = true;
  };
}

export function useFileTextPreview(ext: () => string, fullPath: () => string) {
  const [textContent, setTextContent] = createSignal("");
  const [loadingText, setLoadingText] = createSignal(false);

  createEffect(() => {
    const fileExt = ext();
    const path = fullPath();
    if (!path || !isPreviewText(fileExt)) {
      setTextContent("");
      setLoadingText(false);
      return;
    }
    const cancel = loadTextFile(path, setTextContent, setLoadingText);
    onCleanup(cancel);
  });

  return { textContent, loadingText };
}
