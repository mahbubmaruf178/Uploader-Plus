import { Show, createEffect, createSignal, on, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import { refreshUrlTaskSignal, fetchTasks, showNotification } from "../signals";
import { formatBytes } from "../helpers";

async function submitRefreshUrl(
  taskId: string,
  url: string,
  referer: string,
  cookie: string,
  onSuccess: () => void
): Promise<void> {
  try {
    const res = await ws.request("download/update_url", {
      id: taskId,
      url: url.trim(),
      referer: referer.trim(),
      cookie: cookie.trim(),
      resume: true,
    });
    if (res?.status !== "ok") {
      showNotification(res?.message || res?.error || "Failed updating download address", "error");
      return;
    }
    onSuccess();
    showNotification(res?.message || "Download URL refreshed & resumed!");
    await fetchTasks();
  } catch (err: any) {
    showNotification(err?.message || "Failed updating download address", "error");
  }
}

function useRefreshUrlForm() {
  const [url, setUrl] = createSignal("");
  const [referer, setReferer] = createSignal("");
  const [cookie, setCookie] = createSignal("");
  const close = () => { refreshUrlTaskSignal.value = null; };

  createEffect(
    on(
      () => refreshUrlTaskSignal.value?.id,
      () => {
        const task = refreshUrlTaskSignal.peek();
        if (!task) return;
        setUrl(task.url || "");
        setReferer("");
        setCookie("");
      }
    )
  );

  const submit = async () => {
    const task = refreshUrlTaskSignal.peek();
    if (!task || !url().trim()) return;
    await submitRefreshUrl(task.id, url(), referer(), cookie(), close);
  };

  return { url, setUrl, referer, setReferer, cookie, setCookie, close, submit };
}

function RefreshUrlHeader(props: { downloaded: number; onClose: () => void }): JSX.Element {
  return (
    <div class="flex items-center justify-between pb-3 border-b border-slate-800">
      <div>
        <h3 class="text-sm font-bold text-white flex items-center gap-2">
          <span class="text-indigo-400 flex items-center">{Icons.refresh("w-4 h-4")}</span>
          <span>Refresh Download Address</span>
        </h3>
        <p class="text-[11px] text-slate-400 mt-0.5">
          Update an expired signed URL and resume from {formatBytes(props.downloaded)}
        </p>
      </div>
      <button onClick={props.onClose} class="text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center">
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}

function LabeledMonoInput(props: {
  label: string;
  value: string;
  onInput: (value: string) => void;
  placeholder: string;
  compact?: boolean;
}): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        {props.label}
      </label>
      <input
        type="text"
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        placeholder={props.placeholder}
        class={`w-full rounded-xl bg-slate-900 border border-slate-800 text-white font-mono outline-none focus:border-indigo-500 ${
          props.compact ? "px-3 py-1.5 text-[11px]" : "px-3.5 py-2 text-xs"
        }`}
      />
    </div>
  );
}

function RefreshUrlFields(props: {
  url: string;
  referer: string;
  cookie: string;
  onUrl: (v: string) => void;
  onReferer: (v: string) => void;
  onCookie: (v: string) => void;
}): JSX.Element {
  return (
    <div class="space-y-3">
      <LabeledMonoInput label="New Direct HTTP/HTTPS URL" value={props.url} onInput={props.onUrl} placeholder="https://..." />
      <div class="grid grid-cols-2 gap-2.5">
        <LabeledMonoInput label="Updated Referer (Optional)" value={props.referer} onInput={props.onReferer} placeholder="https://..." compact />
        <LabeledMonoInput label="Updated Cookie (Optional)" value={props.cookie} onInput={props.onCookie} placeholder="session=..." compact />
      </div>
    </div>
  );
}

function RefreshUrlFooter(props: { onClose: () => void; onSubmit: () => void }): JSX.Element {
  return (
    <div class="flex justify-end gap-2.5 pt-2">
      <button onClick={props.onClose} class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors">
        Cancel
      </button>
      <button onClick={props.onSubmit} class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/20">
        Save URL &amp; Resume
      </button>
    </div>
  );
}

export function RefreshUrlModal(): JSX.Element {
  const form = useRefreshUrlForm();
  return (
    <Show when={refreshUrlTaskSignal.value}>
      {(task) => (
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
          onClick={(e) => { if (e.target === e.currentTarget) form.close(); }}
        >
          <div onClick={(e) => e.stopPropagation()} class="bg-[#0D1424] border border-slate-800 rounded-2xl p-6 shadow-2xl w-full max-w-lg space-y-4 relative">
            <RefreshUrlHeader downloaded={task().downloaded || 0} onClose={form.close} />
            <RefreshUrlFields
              url={form.url()} referer={form.referer()} cookie={form.cookie()}
              onUrl={form.setUrl} onReferer={form.setReferer} onCookie={form.setCookie}
            />
            <RefreshUrlFooter onClose={form.close} onSubmit={() => void form.submit()} />
          </div>
        </div>
      )}
    </Show>
  );
}
