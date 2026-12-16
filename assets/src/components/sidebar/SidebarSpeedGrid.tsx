import type { JSX } from "solid-js";
import { telemetrySignal } from "@/lib/telemetry";
import { formatSpeedBps } from "./useSidebarState";

function SpeedArrowIcon(props: {
  direction: "down" | "up";
  active: boolean;
  iconClass: string;
}): JSX.Element {
  const pathD = () =>
    props.direction === "down" ? "M19 14l-7 7m0 0l-7-7m7 7V3" : "M5 10l7-7m0 0l7 7m-7-7v18";

  return (
    <svg
      class={`w-3.5 h-3.5 ${props.iconClass} ${props.active ? "animate-bounce" : ""}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d={pathD()} />
    </svg>
  );
}

function SpeedCardMetric(props: { label: string; speed: number; textClass: string }): JSX.Element {
  return (
    <div class="min-w-0 flex-1">
      <div class="text-[8.5px] text-slate-500 font-extrabold uppercase tracking-wider">
        {props.label}
      </div>
      <div class={`text-[10.5px] font-mono font-bold truncate ${props.textClass}`}>
        {formatSpeedBps(props.speed)}
      </div>
    </div>
  );
}

function SpeedCard(props: {
  label: string;
  title: string;
  speed: number;
  direction: "down" | "up";
  textClass: string;
  badgeClass: string;
}): JSX.Element {
  return (
    <div
      class="flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-900/90 border border-slate-800/80 shadow-xs"
      title={props.title}
    >
      <div class={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${props.badgeClass}`}>
        <SpeedArrowIcon direction={props.direction} active={props.speed > 0} iconClass={props.textClass} />
      </div>
      <SpeedCardMetric label={props.label} speed={props.speed} textClass={props.textClass} />
    </div>
  );
}

export function SidebarSpeedGrid(): JSX.Element {
  const telemetry = () => telemetrySignal.value;
  return (
    <div class="grid grid-cols-2 gap-1.5">
      <SpeedCard
        label="DL SPEED"
        title="Total Active Download Speed"
        speed={telemetry().downloadSpeed}
        direction="down"
        textClass="text-emerald-400"
        badgeClass="bg-emerald-500/10 border-emerald-500/20"
      />
      <SpeedCard
        label="UL SPEED"
        title="Total Active Upload Speed"
        speed={telemetry().uploadSpeed}
        direction="up"
        textClass="text-sky-400"
        badgeClass="bg-sky-500/10 border-sky-500/20"
      />
    </div>
  );
}
