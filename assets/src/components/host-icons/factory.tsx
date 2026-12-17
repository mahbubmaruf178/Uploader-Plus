import type { JSX } from "solid-js";

export type HostIconArg = string | ({ class?: string; className?: string } & Record<string, any>);
export type HostIconFn = (arg?: HostIconArg) => JSX.Element;

const DEFAULT_ICON_CLASS = "w-4 h-4 shrink-0 inline-block";

export function resolveHostIconArgs(arg?: HostIconArg): { cls: string; rest: Record<string, any> } {
  if (typeof arg === "string") {
    return { cls: arg || DEFAULT_ICON_CLASS, rest: {} };
  }
  if (arg && typeof arg === "object") {
    const { class: c, className: cn, ...others } = arg;
    return { cls: c || cn || DEFAULT_ICON_CLASS, rest: others };
  }
  return { cls: DEFAULT_ICON_CLASS, rest: {} };
}

export function makeBrandSvg(renderInner: () => JSX.Element): HostIconFn {
  return function BrandSvg(arg?: HostIconArg): JSX.Element {
    const { cls, rest } = resolveHostIconArgs(arg);
    return (
      <svg class={cls} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
        {renderInner()}
      </svg>
    );
  };
}

export function makeS3BadgeIcon(bg: string, accent: string, label: string): HostIconFn {
  const fontSize = label.length >= 3 ? "7.2" : "8.8";
  return makeBrandSvg(() => (
    <>
      <rect x="2" y="2" width="20" height="20" rx="5.5" fill={bg} />
      <rect x="2.75" y="2.75" width="18.5" height="18.5" rx="4.75" stroke={accent} stroke-opacity="0.45" stroke-width="1.2" />
      <path d="M5.5 6.5h13" stroke={accent} stroke-opacity="0.55" stroke-width="1.4" stroke-linecap="round" />
      <text x="12" y="15.4" text-anchor="middle" fill="#FFFFFF" font-size={fontSize} font-weight="800" font-family="ui-sans-serif, system-ui, sans-serif">
        {label}
      </text>
    </>
  ));
}
