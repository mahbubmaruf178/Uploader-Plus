/**
 * @file login/LoginPage.tsx
 * @description Authentication screen for Uploader Plus Web UI & API.
 * Handles username/password credential submission, session token exchange,
 * and seamless WebSocket re-connection upon successful authentication.
 */

import { createSignal, onMount, type JSX } from "solid-js";
import { login, authErrorSignal, authLoadingSignal } from "@/lib/auth";
import { LoginBrandHeader, LoginFooterNotice, LoginThemeToggle } from "./components/LoginChrome";
import {
  LoginErrorBanner,
  LoginSubmitButton,
  PasswordField,
  UsernameField,
} from "./components/LoginFormFields";

function useLoginForm() {
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [showPassword, setShowPassword] = createSignal(false);
  let usernameRef: HTMLInputElement | undefined;

  onMount(() => {
    usernameRef?.focus();
  });

  const handleSubmit = async (e?: Event) => {
    if (e) e.preventDefault();
    if (!password().trim() || !username().trim() || authLoadingSignal.value) return;
    await login(username(), password());
  };

  return {
    username,
    setUsername,
    password,
    setPassword,
    showPassword,
    toggleShowPassword: () => setShowPassword((v) => !v),
    setUsernameRef: (el: HTMLInputElement) => { usernameRef = el; },
    handleSubmit,
  };
}

function LoginForm(): JSX.Element {
  const form = useLoginForm();
  const loading = () => authLoadingSignal.value;

  return (
    <form onSubmit={(e) => void form.handleSubmit(e)} class="space-y-4">
      <UsernameField
        value={form.username()}
        disabled={loading()}
        onInput={form.setUsername}
        setRef={form.setUsernameRef}
      />
      <PasswordField
        value={form.password()}
        showPassword={form.showPassword()}
        disabled={loading()}
        onInput={form.setPassword}
        onToggleShow={form.toggleShowPassword}
      />
      <LoginSubmitButton
        loading={loading()}
        disabled={loading() || !form.password().trim() || !form.username().trim()}
      />
    </form>
  );
}

export function LoginPage(): JSX.Element {
  return (
    <div class="min-h-screen w-full flex items-center justify-center p-4 bg-[#070A11] relative overflow-hidden select-none">
      <LoginThemeToggle />
      <div class="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-indigo-600/15 blur-3xl pointer-events-none" />
      <div class="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-purple-600/15 blur-3xl pointer-events-none" />
      <div class="relative w-full max-w-md bg-[#0D1424]/90 border border-slate-800/80 backdrop-blur-xl rounded-3xl p-6 sm:p-8 shadow-2xl shadow-indigo-950/40 space-y-6">
        <LoginBrandHeader />
        <LoginErrorBanner error={authErrorSignal.value} />
        <LoginForm />
        <LoginFooterNotice />
      </div>
    </div>
  );
}

export default LoginPage;
