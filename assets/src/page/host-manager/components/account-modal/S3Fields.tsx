import { For, type JSX } from "solid-js";
import { s3ProvidersSignal, type S3ProviderSpec } from "@/lib/providers";

export interface S3FieldsProps {
  search: string;
  onSearchChange: (value: string) => void;
  selectedS3: S3ProviderSpec;
  filteredProviders: S3ProviderSpec[];
  onSelectProvider: (providerId: string) => void;
}

export function S3Fields(props: S3FieldsProps): JSX.Element {
  return (
    <div class="p-3.5 rounded-xl bg-slate-900/90 border border-amber-500/25 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <label class="text-xs font-bold text-amber-300 uppercase tracking-wider">
          S3 Provider ({s3ProvidersSignal.value.length} Supported)
        </label>
        <input
          type="text"
          value={props.search}
          onInput={(e) => props.onSearchChange(e.currentTarget.value)}
          placeholder="Filter provider..."
          class="w-36 py-1 px-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-[11px] focus:border-amber-500 outline-none"
        />
      </div>
      <select
        value={props.selectedS3.id}
        onChange={(e) => props.onSelectProvider(e.currentTarget.value)}
        class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs font-medium focus:border-amber-500 outline-none"
      >
        <For each={props.filteredProviders}>
          {(sp) => (
            <option value={sp.id} selected={props.selectedS3.id === sp.id}>
              {sp.name}
              {sp.location_constraint_required
                ? " (Endpoint + Location Required)"
                : !sp.endpoint_required
                  ? " (Endpoint Optional)"
                  : ""}
            </option>
          )}
        </For>
      </select>
      <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span class="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold">
          Access Key ID ✓
        </span>
        <span class="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold">
          Secret Access Key ✓
        </span>
        <span
          class={`px-2 py-0.5 rounded-md border font-semibold ${
            props.selectedS3.endpoint_required
              ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
              : "bg-slate-800/70 border-slate-700 text-slate-400"
          }`}
        >
          Endpoint {props.selectedS3.endpoint_required ? "✓ Required" : "(Optional)"}
        </span>
        <span
          class={`px-2 py-0.5 rounded-md border font-semibold ${
            props.selectedS3.location_constraint_required
              ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
              : "bg-slate-800/70 border-slate-700 text-slate-400"
          }`}
        >
          Location Constraint{" "}
          {props.selectedS3.location_constraint_required ? "✓ Required" : "(Optional)"}
        </span>
      </div>
    </div>
  );
}
