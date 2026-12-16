import { For, Show, type JSX } from "solid-js";
import { providersSignal, type ProviderFieldSpec } from "@/lib/providers";
import { updateFormData } from "../../signals";
import type { HostFormState } from "../../helpers";

export interface ProviderSelectProps {
  hostname: string;
  isEditing: boolean;
  title: string;
  onHostChange: (nextHost: string) => void;
}

export function ProviderHeaderFields(props: ProviderSelectProps): JSX.Element {
  return (
    <>
      <div>
        <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
          Host Provider
        </label>
        <select
          value={props.hostname}
          disabled={props.isEditing}
          onChange={(e) => props.onHostChange(e.currentTarget.value)}
          class="w-full py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:border-indigo-500 outline-none"
        >
          <For each={providersSignal.value}>
            {(prov) => (
              <option value={prov.id} selected={props.hostname === prov.id}>
                {prov.option_label || prov.display_name}
              </option>
            )}
          </For>
        </select>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
          Account Title
        </label>
        <input
          type="text"
          placeholder="e.g. Primary Cloud Account"
          value={props.title || ""}
          onInput={(e) => updateFormData({ title: e.currentTarget.value })}
          class="w-full py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:border-indigo-500 outline-none"
          required
        />
      </div>
    </>
  );
}

export interface ProviderFieldsProps {
  fields: ProviderFieldSpec[];
  formData: HostFormState;
  resolveLabel: (f: ProviderFieldSpec) => string;
  resolvePlaceholder: (f: ProviderFieldSpec) => string;
  resolveRequired: (f: ProviderFieldSpec) => boolean;
}

export function ProviderFields(props: ProviderFieldsProps): JSX.Element {
  return (
    <div class="space-y-3">
      <For each={props.fields}>
        {(f) => (
          <Show
            when={f.type === "checkbox"}
            fallback={
              <div
                class={
                  f.col === "host"
                    ? "w-2/3 inline-block pr-1"
                    : f.col === "port"
                      ? "w-1/3 inline-block pl-1"
                      : "block"
                }
              >
                <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                  {props.resolveLabel(f)}
                </label>
                <input
                  type={f.type || "text"}
                  placeholder={props.resolvePlaceholder(f)}
                  value={
                    props.formData[f.key] !== undefined && props.formData[f.key] !== null
                      ? props.formData[f.key]
                      : ""
                  }
                  onInput={(e) =>
                    updateFormData({
                      [f.key]:
                        f.type === "number"
                          ? parseInt(e.currentTarget.value, 10) || 0
                          : e.currentTarget.value,
                    })
                  }
                  class={`w-full py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs ${
                    f.mono ? "font-mono" : ""
                  } focus:border-indigo-500 outline-none`}
                  required={props.resolveRequired(f)}
                />
              </div>
            }
          >
            <div class="flex items-center gap-2 pt-1">
              <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={!!props.formData[f.key]}
                  onChange={(e) => updateFormData({ [f.key]: e.currentTarget.checked })}
                  class="rounded border-slate-700 bg-slate-800 text-indigo-500 focus:ring-0"
                />
                <span>{f.label}</span>
              </label>
            </div>
          </Show>
        )}
      </For>
    </div>
  );
}
