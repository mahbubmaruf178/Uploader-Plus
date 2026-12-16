import type { JSX } from "solid-js";
import { updateDraftField } from "../../signals";
import { SettingMeta } from "../../helpers";

export function UserAgentCard(props: { userAgent?: string }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2 md:col-span-2">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
        <label class="font-bold text-slate-200 block">Custom HTTP User-Agent Header</label>
        <SettingMeta tomlKey="UserAgent" def="'UploaderPlus/2.0'" range="Min: 1 char | Valid HTTP header" />
      </div>
      <p class="text-[11px] text-slate-400">
        Custom HTTP User-Agent header sent during inspection and downloads to prevent CDN blocks.
      </p>
      <input
        type="text"
        value={props.userAgent ?? ""}
        onInput={(e) => updateDraftField("UserAgent", e.currentTarget.value)}
        onBlur={(e) => {
          if (!e.currentTarget.value.trim()) updateDraftField("UserAgent", "UploaderPlus/2.0");
        }}
        class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
        placeholder="UploaderPlus/2.0"
      />
    </div>
  );
}
