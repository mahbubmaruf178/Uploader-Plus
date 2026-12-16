import type { JSX } from "solid-js";

interface KpiCardShellProps {
  title: string;
  hoverBorderClass: string;
  iconBoxClass: string;
  icon: JSX.Element;
  footer: JSX.Element;
  children: JSX.Element;
  onClick: () => void;
}

export function KpiCardShell(props: KpiCardShellProps): JSX.Element {
  return (
    <div
      onClick={() => props.onClick()}
      class={`bg-[#0D1424] ${props.hoverBorderClass} border border-slate-800/80 rounded-2xl p-5 shadow-lg transition-all cursor-pointer group`}
    >
      <div class="flex items-center justify-between mb-3">
        <span class="text-xs font-bold uppercase tracking-wider text-slate-400">{props.title}</span>
        <span class={`h-9 w-9 rounded-xl border flex items-center justify-center ${props.iconBoxClass}`}>
          {props.icon}
        </span>
      </div>
      {props.children}
      <div class="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
        {props.footer}
      </div>
    </div>
  );
}
