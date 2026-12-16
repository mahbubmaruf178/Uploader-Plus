import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";

export function LoginErrorBanner(props: { error: string | null }): JSX.Element {
  return (
    <Show when={props.error}>
      {(errMsg) => (
        <div class="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center gap-2.5 animate-fadeIn">
          <span class="shrink-0 flex items-center">
            {Icons.alertTriangle("w-4 h-4 text-rose-400")}
          </span>
          <span class="flex-1">{errMsg()}</span>
        </div>
      )}
    </Show>
  );
}

export function UsernameField(props: {
  value: string;
  disabled: boolean;
  onInput: (val: string) => void;
  setRef: (el: HTMLInputElement) => void;
}): JSX.Element {
  return (
    <div class="space-y-1.5">
      <label class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
        Username
      </label>
      <div class="relative flex items-center">
        <input
          ref={props.setRef}
          type="text"
          value={props.value}
          onInput={(e) => props.onInput(e.currentTarget.value)}
          autocomplete="username"
          placeholder="Enter username (default: admin)..."
          disabled={props.disabled}
          class="w-full px-3.5 py-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-white text-xs placeholder-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
        />
      </div>
    </div>
  );
}

function PasswordToggleIcon(props: { visible: boolean; onToggle: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => props.onToggle()}
      class="absolute right-3 p-1 rounded-lg text-slate-500 hover:text-slate-300 transition-colors cursor-pointer flex items-center justify-center"
      title={props.visible ? "Hide password" : "Show password"}
      tabIndex={-1}
    >
      {props.visible ? Icons.eyeOff("w-4 h-4") : Icons.eye("w-4 h-4")}
    </button>
  );
}

function PasswordHeader(props: { showPassword: boolean; onToggleShow: () => void }): JSX.Element {
  return (
    <div class="flex items-center justify-between">
      <label class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
        Password
      </label>
      <button
        type="button"
        onClick={() => props.onToggleShow()}
        class="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
        tabIndex={-1}
      >
        {props.showPassword ? "Hide password" : "Show password"}
      </button>
    </div>
  );
}

export function PasswordField(props: {
  value: string;
  showPassword: boolean;
  disabled: boolean;
  onInput: (val: string) => void;
  onToggleShow: () => void;
}): JSX.Element {
  return (
    <div class="space-y-1.5">
      <PasswordHeader showPassword={props.showPassword} onToggleShow={props.onToggleShow} />
      <div class="relative flex items-center">
        <input
          type={props.showPassword ? "text" : "password"}
          value={props.value}
          onInput={(e) => props.onInput(e.currentTarget.value)}
          autocomplete="current-password"
          placeholder="Enter password (default: admin)..."
          disabled={props.disabled}
          class="w-full pl-3.5 pr-10 py-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-white text-xs placeholder-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
        />
        <PasswordToggleIcon visible={props.showPassword} onToggle={props.onToggleShow} />
      </div>
    </div>
  );
}

function LoginSpinner(): JSX.Element {
  return (
    <svg class="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
      <path
        class="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

export function LoginSubmitButton(props: { loading: boolean; disabled: boolean }): JSX.Element {
  return (
    <button
      type="submit"
      disabled={props.disabled}
      class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:hover:bg-indigo-600 text-white text-xs font-bold shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
    >
      <Show
        when={props.loading}
        fallback={
          <>
            <span>Unlock Console</span>
            <span class="text-sm">→</span>
          </>
        }
      >
        <LoginSpinner />
        <span>Verifying Credentials...</span>
      </Show>
    </button>
  );
}
