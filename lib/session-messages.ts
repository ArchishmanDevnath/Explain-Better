/** Calm explanation for a failed guest session. Never shows raw error details. */
export function guestSessionMessage(code: string | undefined): string {
  if (code === "session_timeout") {
    return "We couldn't start your guest session (it took too long). Check your connection and retry.";
  }
  if (code === "anonymous_provider_disabled") {
    return "We couldn't start your guest session. Guest access is switched off on our side right now.";
  }
  return "We couldn't start your guest session.";
}
