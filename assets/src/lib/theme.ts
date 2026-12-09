import { signal } from "./signal";
import type { ThemeMode } from "@/types/app";

const STORAGE_KEY = "up_theme";

function readInitialTheme(): ThemeMode {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "light" || attr === "dark") return attr;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch (_) {}
  return "dark";
}

export const themeSignal = signal<ThemeMode>(readInitialTheme());

export function applyTheme(nextTheme: ThemeMode | string): ThemeMode {
  const theme: ThemeMode = nextTheme === "light" ? "light" : "dark";
  themeSignal.value = theme;

  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "light" ? "#FFFFFF" : "#0B0F19");
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch (_) {}

  return theme;
}

export function toggleTheme(): ThemeMode {
  return applyTheme(themeSignal.value === "dark" ? "light" : "dark");
}

applyTheme(themeSignal.value);
