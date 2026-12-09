import { signal } from "./signal";
import ws from "./ws";

export const authRequiredSignal = signal<boolean>(window.__UP_AUTH_REQUIRED__ === true);
export const isAuthenticatedSignal = signal<boolean>(
  window.__UP_AUTHENTICATED__ === true || !window.__UP_AUTH_REQUIRED__
);
export const sessionTokenSignal = signal<string>(window.__UP_SESSION_TOKEN__ || "");
export const currentUsernameSignal = signal<string>("");
export const authSourceSignal = signal<string>("sqlite");
export const authErrorSignal = signal<string | null>(null);
export const authLoadingSignal = signal<boolean>(false);

ws.on("ws/auth-expired", () => {
  isAuthenticatedSignal.value = false;
  sessionTokenSignal.value = "";
  currentUsernameSignal.value = "";
  window.__UP_SESSION_TOKEN__ = "";
  window.__UP_AUTHENTICATED__ = false;
});

export async function login(username: string, password: string): Promise<boolean> {
  authLoadingSignal.value = true;
  authErrorSignal.value = null;

  const cleanUsername = (username || "").trim() || "admin";

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: cleanUsername,
        password: password || "",
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.status === "ok") {
      isAuthenticatedSignal.value = true;
      sessionTokenSignal.value = data.token || "authenticated";
      currentUsernameSignal.value = cleanUsername;
      window.__UP_SESSION_TOKEN__ = data.token || "";
      window.__UP_AUTHENTICATED__ = true;
      authErrorSignal.value = null;

      ws.connect(data.token);
      return true;
    } else {
      authErrorSignal.value = data.message || "Incorrect username or password";
      return false;
    }
  } catch (err: any) {
    authErrorSignal.value = err?.message || "Network error while connecting to server";
    return false;
  } finally {
    authLoadingSignal.value = false;
  }
}

export async function changeCredentials({
  currentPassword = "",
  newUsername = "",
  newPassword = "",
  confirmPassword = "",
  revokeOthers = true,
}: {
  currentPassword?: string;
  newUsername?: string;
  newPassword?: string;
  confirmPassword?: string;
  revokeOthers?: boolean;
}): Promise<{ ok: boolean; message: string; username?: string; sessionRotated?: boolean }> {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (sessionTokenSignal.value) {
      headers["X-Auth-Token"] = sessionTokenSignal.value;
    }

    const res = await fetch("/api/auth/credentials", {
      method: "POST",
      headers,
      body: JSON.stringify({
        current_password: currentPassword,
        new_username: newUsername,
        new_password: newPassword,
        confirm_password: confirmPassword,
        revoke_others: revokeOthers,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.status === "ok") {
      if (data.username) {
        currentUsernameSignal.value = data.username;
      }
      if (data.auth_source) {
        authSourceSignal.value = data.auth_source;
      }
      if (data.session_rotated && data.token) {
        sessionTokenSignal.value = data.token;
        window.__UP_SESSION_TOKEN__ = data.token;
        ws.connect(data.token);
      }
      return {
        ok: true,
        message: data.message || "Credentials updated successfully",
        username: data.username,
        sessionRotated: data.session_rotated === true,
      };
    }

    return {
      ok: false,
      message: data.message || "Failed to update credentials",
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || "Network error while updating credentials",
    };
  }
}

export async function logout(): Promise<void> {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch (_) {}

  isAuthenticatedSignal.value = false;
  sessionTokenSignal.value = "";
  currentUsernameSignal.value = "";
  window.__UP_SESSION_TOKEN__ = "";
  window.__UP_AUTHENTICATED__ = false;

  ws.disconnect();
}

export async function checkAuth(): Promise<void> {
  try {
    const res = await fetch("/api/auth/status");
    if (res.ok) {
      const data = await res.json();
      authRequiredSignal.value = data.auth_required === true;
      isAuthenticatedSignal.value = data.authenticated === true || !data.auth_required;
      if (data.username) {
        currentUsernameSignal.value = data.username;
      }
      if (data.auth_source) {
        authSourceSignal.value = data.auth_source;
      }
    }
  } catch (_) {}
}
