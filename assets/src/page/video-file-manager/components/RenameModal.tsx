import { Show, createEffect, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import { resolveItemName, resolveItemID, type RemoteItem } from "../helpers";
import { IconRename } from "../icons";

export interface RenameModalProps {
  item: RemoteItem;
  hostname: string;
  accountTitle: string;
  onClose: () => void;
  onSuccess: (newName: string) => void;
}

export default function RenameModal(props: RenameModalProps): JSX.Element {
  const [newName, setNewName] = createSignal(resolveItemName(props.item));
  const [saving, setSaving] = createSignal(false);
  const [errMsg, setErrMsg] = createSignal("");
  let inputRef: HTMLInputElement | undefined;

  onMount(() => {
    inputRef?.focus();
  });

  createEffect(() => {
    setNewName(resolveItemName(props.item));
  });

  createEffect(() => {
    const isFolder = props.item._type === "folder";
    const route = isFolder ? "host/renamefolder" : "host/renamefile";
    const handler = (res: any) => {
      setSaving(false);
      if (res && res.status === "ok") {
        props.onSuccess(newName().trim());
        props.onClose();
      } else {
        setErrMsg(res?.message || "Rename failed");
      }
    };
    ws.on(route, handler);
    onCleanup(() => ws.off(route, handler));
  });

  const handleSubmit = (e?: Event) => {
    e?.preventDefault?.();
    const trimmed = newName().trim();
    const currentName = resolveItemName(props.item);
    if (!trimmed) {
      setErrMsg("Name cannot be empty");
      return;
    }
    if (trimmed === currentName) {
      props.onClose();
      return;
    }
    setSaving(true);
    setErrMsg("");
    const id = resolveItemID(props.item);
    if (props.item._type === "folder") {
      ws.send("host/renamefolder", {
        hostname: props.hostname,
        title: props.accountTitle,
        folder_id: id,
        name: trimmed,
      });
    } else {
      ws.send("host/renamefile", {
        hostname: props.hostname,
        title: props.accountTitle,
        file_id: id,
        name: trimmed,
      });
    }
  };

  return (
    <div
      style="position:fixed;inset:0;background:rgba(0,0,0,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px;"
      onClick={() => props.onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        style="background:#0f172a;border:1px solid #1e293b;border-radius:14px;width:100%;max-width:440px;padding:22px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.65);display:flex;flex-direction:column;gap:16px;"
      >
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px;">
          <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;">
            <span style="color:#818cf8;">
              <IconRename />
            </span>
            <span>Rename {props.item._type === "folder" ? "Folder" : "File"}</span>
          </div>
          <button
            type="button"
            onClick={() => props.onClose()}
            style="background:none;border:none;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center;"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        <Show when={errMsg()}>
          <div style="background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.3);color:#fca5a5;padding:10px 12px;border-radius:8px;font-size:12px;display:flex;align-items:center;gap:6px;">
            <span style="display:inline-flex;color:#f87171;">{Icons.alertTriangle("w-4 h-4")}</span>
            <span>{errMsg()}</span>
          </div>
        </Show>

        <div>
          <label style="display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;">
            New Name
          </label>
          <input
            ref={inputRef}
            type="text"
            autofocus
            value={newName()}
            onInput={(e) => setNewName(e.currentTarget.value)}
            disabled={saving()}
            style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #334155;border-radius:10px;color:#f8fafc;font-size:13px;outline:none;"
          />
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px;">
          <button
            type="button"
            onClick={() => props.onClose()}
            disabled={saving()}
            style="padding:8px 16px;background:#1e293b;border:1px solid #334155;border-radius:8px;color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer;"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving()}
            style={`padding:8px 18px;background:#4f46e5;border:none;border-radius:8px;color:#fff;font-size:12px;font-weight:700;cursor:pointer;opacity:${saving() ? 0.6 : 1};`}
          >
            {saving() ? "Saving..." : "Rename"}
          </button>
        </div>
      </form>
    </div>
  );
}
