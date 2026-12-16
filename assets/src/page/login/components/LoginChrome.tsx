import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import AppLogo from "@/components/AppLogo";
import { themeSignal, toggleTheme } from "@/lib/theme";

export function LoginThemeToggle(): JSX.Element {
  const isDark = () => themeSignal.value === "dark";
  return (
    <button
      type="button"
      onClick={() => toggleTheme()}
      class="fixed top-4 right-4 z-20 p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-amber-400 shadow-lg cursor-pointer transition-colors flex items-center gap-2 text-xs font-semibold"
      title={isDark() ? "Switch to White (Light) Mode" : "Switch to Dark Mode"}
      aria-label="Toggle theme"
    >
      {isDark() ? Icons.sun("w-4 h-4") : Icons.moon("w-4 h-4 text-indigo-400")}
      <span class="hidden sm:inline text-slate-300">{isDark() ? "Light" : "Dark"}</span>
    </button>
  );
}

export function LoginBrandHeader(): JSX.Element {
  return (
    <div class="flex flex-col items-center text-center space-y-3">
      <AppLogo size="w-14 h-14" />
      <div class="space-y-1">
        <div class="flex items-center justify-center gap-2">
          <span class="text-xl font-bold tracking-tight text-white">Uploader</span>
          <span class="text-xs font-bold px-2 py-0.5 rounded bg-indigo-600 text-white tracking-wide">
            PLUS
          </span>
        </div>
        <p class="text-xs font-medium text-slate-400">Web Console Access Locked</p>
      </div>
    </div>
  );
}

export function LoginFooterNotice(): JSX.Element {
  return (
    <div class="pt-2 border-t border-slate-800/60 flex items-center justify-center gap-2 text-[11px] text-slate-500">
      <span class="flex items-center">{Icons.key("w-3.5 h-3.5 text-indigo-400")}</span>
      <span>
        Default credentials:{" "}
        <code class="px-1.5 py-0.5 rounded bg-slate-800/80 text-indigo-300 font-mono">admin</code>{" "}
        / <code class="px-1.5 py-0.5 rounded bg-slate-800/80 text-indigo-300 font-mono">admin</code>
      </span>
    </div>
  );
}
