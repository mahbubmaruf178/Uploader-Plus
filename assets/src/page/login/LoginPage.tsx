/**
 * @file login/LoginPage.tsx
 * @description Authentication screen for Uploader Plus Web UI & API.
 * Handles username/password credential submission, session token exchange,
 * and seamless WebSocket re-connection upon successful authentication.
 */

import { Show, createSignal, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import AppLogo from "@/components/AppLogo";
import {
  login,
  authErrorSignal,
  authLoadingSignal,
} from "@/lib/auth";
import { themeSignal, toggleTheme } from "@/lib/theme";

export function LoginPage(): JSX.Element {
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [showPassword, setShowPassword] = createSignal(false);
  let usernameRef: HTMLInputElement | undefined;

  const error = () => authErrorSignal.value;
  const loading = () => authLoadingSignal.value;

  onMount(() => {
    if (usernameRef) {
      usernameRef.focus();
    }
  });

  const handleSubmit = async (e?: Event) => {
    if (e) e.preventDefault();
    if (!password().trim() || !username().trim() || loading()) return;
    await login(username(), password());
  };

  return (
    <div class="min-h-screen w-full flex items-center justify-center p-4 bg-[#070A11] relative overflow-hidden select-none">
      {/* Corner Dark / Light Theme Toggle */}
      <button
        type="button"
        onClick={() => toggleTheme()}
        class="fixed top-4 right-4 z-20 p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-amber-400 shadow-lg cursor-pointer transition-colors flex items-center gap-2 text-xs font-semibold"
        title={themeSignal.value === "dark" ? "Switch to White (Light) Mode" : "Switch to Dark Mode"}
        aria-label="Toggle theme"
      >
        {themeSignal.value === "dark" ? Icons.sun("w-4 h-4") : Icons.moon("w-4 h-4 text-indigo-400")}
        <span class="hidden sm:inline text-slate-300">{themeSignal.value === "dark" ? "Light" : "Dark"}</span>
      </button>

      {/* Background Ambient Glows */}
      <div class="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-indigo-600/15 blur-3xl pointer-events-none" />
      <div class="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-purple-600/15 blur-3xl pointer-events-none" />

      {/* Main Login Container */}
      <div class="relative w-full max-w-md bg-[#0D1424]/90 border border-slate-800/80 backdrop-blur-xl rounded-3xl p-6 sm:p-8 shadow-2xl shadow-indigo-950/40 space-y-6">
        {/* Brand Header */}
        <div class="flex flex-col items-center text-center space-y-3">
          <AppLogo size="w-14 h-14" />
          <div class="space-y-1">
            <div class="flex items-center justify-center gap-2">
              <span class="text-xl font-bold tracking-tight text-white">Uploader</span>
              <span class="text-xs font-bold px-2 py-0.5 rounded bg-indigo-600 text-white tracking-wide">PLUS</span>
            </div>
            <p class="text-xs font-medium text-slate-400">
              Web Console Access Locked
            </p>
          </div>
        </div>

        {/* Error Notification */}
        <Show when={error()}>
          {(errMsg) => (
            <div class="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center gap-2.5 animate-fadeIn">
              <span class="shrink-0 flex items-center">{Icons.alertTriangle("w-4 h-4 text-rose-400")}</span>
              <span class="flex-1">{errMsg()}</span>
            </div>
          )}
        </Show>

        {/* Login Form */}
        <form onSubmit={(e) => void handleSubmit(e)} class="space-y-4">
          {/* Username Input */}
          <div class="space-y-1.5">
            <label class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Username
            </label>
            <div class="relative flex items-center">
              <input
                ref={usernameRef}
                type="text"
                value={username()}
                onInput={(e) => setUsername(e.currentTarget.value)}
                autocomplete="username"
                placeholder="Enter username (default: admin)..."
                disabled={loading()}
                class="w-full px-3.5 py-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-white text-xs placeholder-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
              />
            </div>
          </div>

          {/* Password Input */}
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword())}
                class="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
                tabIndex={-1}
              >
                {showPassword() ? "Hide password" : "Show password"}
              </button>
            </div>
            <div class="relative flex items-center">
              <input
                type={showPassword() ? "text" : "password"}
                value={password()}
                onInput={(e) => setPassword(e.currentTarget.value)}
                autocomplete="current-password"
                placeholder="Enter password (default: admin)..."
                disabled={loading()}
                class="w-full pl-3.5 pr-10 py-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-white text-xs placeholder-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword())}
                class="absolute right-3 p-1 rounded-lg text-slate-500 hover:text-slate-300 transition-colors cursor-pointer flex items-center justify-center"
                title={showPassword() ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showPassword() ? Icons.eyeOff("w-4 h-4") : Icons.eye("w-4 h-4")}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading() || !password().trim() || !username().trim()}
            class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:hover:bg-indigo-600 text-white text-xs font-bold shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Show
              when={loading()}
              fallback={
                <>
                  <span>Unlock Console</span>
                  <span class="text-sm">→</span>
                </>
              }
            >
              <svg class="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span>Verifying Credentials...</span>
            </Show>
          </button>
        </form>

        {/* Default Credentials Notice */}
        <div class="pt-2 border-t border-slate-800/60 flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <span class="flex items-center">{Icons.key("w-3.5 h-3.5 text-indigo-400")}</span>
          <span>
            Default credentials:{" "}
            <code class="px-1.5 py-0.5 rounded bg-slate-800/80 text-indigo-300 font-mono">admin</code> /{" "}
            <code class="px-1.5 py-0.5 rounded bg-slate-800/80 text-indigo-300 font-mono">admin</code>
          </span>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
