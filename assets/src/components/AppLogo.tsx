import type { JSX } from "solid-js";

export interface AppLogoProps {
  size?: string;
  className?: string;
}

export function AppLogo(props: AppLogoProps): JSX.Element {
  return (
    <div class={`shrink-0 flex items-center justify-center ${props.size ?? "w-10 h-10"} ${props.className ?? ""}`}>
      <img
        src="/favicon.svg"
        alt="Uploader Plus Logo"
        class="w-full h-full object-contain select-none pointer-events-none"
      />
    </div>
  );
}

export default AppLogo;
