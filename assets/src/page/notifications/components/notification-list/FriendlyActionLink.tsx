import { Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import type { FriendlyAction } from "../../helpers";

function InternalActionLink(props: { href: string; label: string }): JSX.Element {
  return (
    <A
      href={props.href}
      onClick={(e) => e.stopPropagation()}
      class="px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-xs font-bold transition-all inline-flex items-center gap-1 shadow-xs cursor-pointer"
    >
      <span>{props.label}</span>
      <span class="text-slate-400">{Icons.chevronRight("w-3 h-3")}</span>
    </A>
  );
}

function ExternalActionLink(props: { url: string; label: string }): JSX.Element {
  return (
    <a
      href={props.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      class="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
    >
      <span>{props.label}</span>
      {Icons.externalLink("w-3.5 h-3.5")}
    </a>
  );
}

export function FriendlyActionLink(props: { action?: FriendlyAction }): JSX.Element {
  return (
    <Show when={props.action}>
      {(action) => (
        <Show when={action().url} fallback={<InternalActionLink href={action().href || "/"} label={action().label} />}>
          {(url) => <ExternalActionLink url={url()} label={action().label} />}
        </Show>
      )}
    </Show>
  );
}
