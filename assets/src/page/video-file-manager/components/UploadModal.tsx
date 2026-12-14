import { For, Show, createEffect, createMemo, createSignal, onCleanup, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { showAlert } from "@/lib/dialog";
import { getProviderName } from "@/lib/providers";
import ws from "@/lib/ws";
import { formatBytes, formatSpeed } from "../helpers";

export interface UploadModalProps {
  hostname: string;
  accountTitle?: string;
  currentFolderID?: string;
  onClose: () => void;
  onComplete?: () => void;
}

interface LocalFileEntry {
  path: string;
  name: string;
  size: number;
}

interface UploadProgressState {
  percent: number;
  uploaded: number;
  total: number;
  speed: number;
}

export default function UploadModal(props: UploadModalProps): JSX.Element {
  const [localFiles, setLocalFiles] = createSignal<LocalFileEntry[]>([]);
  const [selectedFilePath, setSelectedFilePath] = createSignal("");
  const [targetFolderID, setTargetFolderID] = createSignal(props.currentFolderID || "");
  const [uploading, setUploading] = createSignal(false);
  const [progress, setProgress] = createSignal<UploadProgressState | null>(null);
  const [uploadResult, setUploadResult] = createSignal<Record<string, any> | null>(null);
  const [uploadError, setUploadError] = createSignal<string | null>(null);
  const [activeUploadId, setActiveUploadId] = createSignal<string | null>(null);

  createEffect(() => {
    void props.hostname;
    const handler = (data: any) => {
      if (data.status === "ok" && data.files) {
        setLocalFiles(data.files);
        if (data.files.length > 0 && !selectedFilePath()) {
          setSelectedFilePath(data.files[0].path);
        }
      }
    };
    ws.on("host/local-files", handler);
    ws.send("host/local-files", {});

    const matchesActive = (data: any) => {
      const uid = activeUploadId();
      return Boolean(uid && data?.upload_id && String(data.upload_id) === uid);
    };

    const handleProgress = (data: any) => {
      if (matchesActive(data)) {
        setProgress({
          percent: Number(data.percent || 0),
          uploaded: Number(data.uploaded || 0),
          total: Number(data.total || 0),
          speed: Number(data.speed || 0),
        });
      }
    };

    const handleComplete = (data: any) => {
      if (matchesActive(data)) {
        setUploading(false);
        setActiveUploadId(null);
        const res = data.result;
        setUploadResult(
          typeof res === "object" && res !== null ? res : { url: typeof res === "string" ? res : "" }
        );
        if (props.onComplete) props.onComplete();
      }
    };

    const handleError = (data: any) => {
      if (matchesActive(data)) {
        setUploading(false);
        setActiveUploadId(null);
        setUploadError(data.message || "Upload failed");
      }
    };

    ws.on("host/upload-progress", handleProgress);
    ws.on("host/upload-complete", handleComplete);
    ws.on("host/upload-error", handleError);

    onCleanup(() => {
      ws.off("host/local-files", handler);
      ws.off("host/upload-progress", handleProgress);
      ws.off("host/upload-complete", handleComplete);
      ws.off("host/upload-error", handleError);
    });
  });

  const handleStartUpload = () => {
    if (!selectedFilePath().trim()) {
      setUploadError("Please select or enter a valid local file path");
      return;
    }
    const uid = `vfm_up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setActiveUploadId(uid);
    setUploading(true);
    setUploadError(null);
    setUploadResult(null);
    setProgress({ percent: 0, uploaded: 0, total: 0, speed: 0 });

    ws.send("host/upload", {
      upload_id: uid,
      hostname: props.hostname,
      title: props.accountTitle || "",
      file_path: selectedFilePath().trim(),
      folder_id: targetFolderID().trim(),
    });
  };

  const videoURL = createMemo(() => {
    const res = uploadResult();
    if (!res) return "";
    const direct =
      res.url ||
      res.watch_url ||
      res.link ||
      res.result?.url ||
      res.result?.watch_url ||
      res.result?.link;
    if (typeof direct === "string" && /^https?:\/\//i.test(direct.trim())) {
      return direct.trim();
    }
    const code = res.filecode || res.file_code || res.result?.filecode || res.result?.file_id;
    const h = (props.hostname || "").toLowerCase();
    if (code) {
      if (h === "streamtape") return `https://streamtape.com/v/${code}`;
      if (h === "doodstream" || h === "dood") return `https://doodstream.com/d/${code}`;
    }
    return "";
  });

  const hostDisplayName = createMemo(() => getProviderName(props.hostname || "doodstream"));

  return (
    <div style="position:fixed;inset:0;background:rgba(0,0,0,0.7);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:999;padding:16px;">
      <div style="background:#0D1424;border:1px solid #1e293b;border-radius:16px;width:100%;max-width:540px;padding:24px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.5);display:flex;flex-direction:column;gap:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px;">
          <div>
            <h3 style="font-size:16px;font-weight:700;margin:0;color:#fff;display:flex;align-items:center;gap:8px;">
              <span class="inline-flex items-center gap-1.5">
                {Icons.cloudUpload("w-4 h-4 text-indigo-400")}{" "}
                <span>
                  Upload Video to {hostDisplayName()}
                  {props.accountTitle ? ` · ${props.accountTitle}` : ""}
                </span>
              </span>
            </h3>
            <p style="font-size:11px;color:#94a3b8;margin:2px 0 0 0;">
              Stream local video file directly from server disk
            </p>
          </div>
          <button
            onClick={() => props.onClose()}
            style="background:none;border:none;color:#94a3b8;cursor:pointer;padding:4px;display:inline-flex;align-items:center;"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        <Show when={uploadError()}>
          <div style="background:rgba(244,63,94,0.1);border:1px solid rgba(244,63,94,0.3);color:#fda4af;padding:12px;border-radius:10px;font-size:12px;display:flex;align-items:center;gap:8px;">
            <span style="display:inline-flex;color:#fb7185;">{Icons.alertTriangle("w-4 h-4")}</span>{" "}
            <span>{uploadError()}</span>
          </div>
        </Show>

        <Show when={uploadResult()}>
          <div style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);color:#6ee7b7;padding:14px;border-radius:12px;font-size:12px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;gap:6px;font-weight:700;">
              <span style="display:inline-flex;color:#34d399;">{Icons.checkCircle("w-4 h-4")}</span>
              <span>Upload Successful!</span>
            </div>
            <Show when={videoURL()}>
              <div style="display:flex;align-items:center;gap:8px;background:rgba(0,0,0,0.3);padding:8px 12px;border-radius:8px;font-family:monospace;word-break:break-all;">
                <a href={videoURL()} target="_blank" style="color:#38bdf8;text-decoration:underline;flex:1;">
                  {videoURL()}
                </a>
                <button
                  onClick={() => {
                    void navigator.clipboard.writeText(videoURL());
                    void showAlert({
                      title: "Link Copied",
                      message: "Video link copied to clipboard!",
                      variant: "success",
                    });
                  }}
                  style="background:#3b82f6;border:none;color:#fff;padding:4px 10px;border-radius:6px;font-size:11px;cursor:pointer;font-weight:600;"
                >
                  Copy
                </button>
              </div>
            </Show>
          </div>
        </Show>

        <div style="display:flex;flex-direction:column;gap:14px;">
          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;">
              Select Local Video File ({localFiles().length} found)
            </label>
            <Show when={localFiles().length > 0}>
              <select
                value={selectedFilePath()}
                onChange={(e) => setSelectedFilePath(e.currentTarget.value)}
                disabled={uploading()}
                style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none;margin-bottom:8px;"
              >
                <For each={localFiles()}>
                  {(f) => (
                    <option value={f.path} selected={selectedFilePath() === f.path}>
                      {f.name} ({formatBytes(f.size)})
                    </option>
                  )}
                </For>
              </select>
            </Show>
            <input
              type="text"
              value={selectedFilePath()}
              onInput={(e) => setSelectedFilePath(e.currentTarget.value)}
              disabled={uploading()}
              placeholder="Or enter file path e.g. downloads/sample-video.mp4"
              style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none;"
            />
          </div>

          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;">
              Remote Folder ID (Optional)
            </label>
            <input
              type="text"
              value={targetFolderID()}
              onInput={(e) => setTargetFolderID(e.currentTarget.value)}
              disabled={uploading()}
              placeholder="Root directory (or enter folder ID)"
              style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none;"
            />
          </div>

          <Show when={uploading() && progress()}>
            {(prog) => (
              <div style="background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600;">
                  <span style="color:#818cf8;display:flex;align-items:center;gap:6px;">
                    <span class="inline-flex text-amber-400">{Icons.zap("w-3.5 h-3.5")}</span>
                    <span>Streaming to {props.hostname}...</span>
                  </span>
                  <span style="color:#10b981;font-family:monospace;font-weight:700;">
                    {(prog().percent || 0).toFixed(1)}%
                  </span>
                </div>

                <div style="height:8px;background:#1e293b;border-radius:999px;overflow:hidden;">
                  <div
                    style={`height:100%;width:${prog().percent || 0}%;background:linear-gradient(90deg, #6366f1, #a855f7, #10b981);border-radius:999px;transition:width 0.2s;`}
                  />
                </div>

                <div style="display:flex;justify-content:space-between;font-size:11px;font-family:monospace;color:#94a3b8;">
                  <span>
                    Speed: <strong style="color:#38bdf8;">{formatSpeed(prog().speed) || "0 B/s"}</strong>
                  </span>
                  <span>
                    Uploaded:{" "}
                    <strong style="color:#f1f5f9;">
                      {formatBytes(prog().uploaded)} / {formatBytes(prog().total)}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </Show>
        </div>

        <div style="display:flex;gap:10px;justify-content:flex-end;padding-top:8px;border-top:1px solid #1e293b;">
          <button
            onClick={() => props.onClose()}
            disabled={uploading()}
            style="padding:10px 18px;background:#1e293b;border:none;border-radius:10px;color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer;"
          >
            {uploadResult() ? "Close" : "Cancel"}
          </button>
          <Show when={!uploadResult()}>
            <button
              onClick={handleStartUpload}
              disabled={uploading()}
              style={`padding:10px 22px;background:#4f46e5;border:none;border-radius:10px;color:#fff;font-size:12px;font-weight:700;cursor:pointer;opacity:${uploading() ? 0.6 : 1};`}
            >
              {uploading() ? "Uploading..." : "Start Video Upload"}
            </button>
          </Show>
        </div>
      </div>
    </div>
  );
}
