type SignOutReason = "inactivity" | "manual" | "expired";

export function createSignOut(
  tokenRef: { current: string | null },
  clearSession: () => void,
  navigate: (path: string) => void,
) {
  return (reason: SignOutReason = "manual") => {
    // A pending /auth/me can return 401 before React commits the logout.
    // Read the live ref, not the token from the last render.
    if (!tokenRef.current) return;
    clearSession();
    navigate(reason === "inactivity" || reason === "expired" ? `/auth?reason=${reason}` : "/auth");
  };
}

export function signOutNotice(search: string) {
  const reason = new URLSearchParams(search).get("reason");
  return reason === "inactivity"
    ? "You were signed out after 15 minutes of inactivity. Sign in again to continue."
    : reason === "expired"
      ? "Your session expired. Sign in again to continue."
      : null;
}
