/**
 * Remembers that this tab ended a session on purpose. After a sign out, the next
 * sign in must start at the role home page, never at the page the previous user
 * left behind (which ProtectedRoute stores in the login location state).
 */
const KEY = "feron-signed-out";

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function markSignedOut(): void {
  storage()?.setItem(KEY, "1");
}

export function clearSignedOut(): void {
  storage()?.removeItem(KEY);
}

export function wasSignedOut(): boolean {
  return storage()?.getItem(KEY) === "1";
}
