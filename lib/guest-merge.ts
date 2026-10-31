import { createClient } from "@/lib/supabase/client";

// Logging in to a saved account replaces the guest session on this device. To keep the
// guest's answers, we remember the guest's access token just before logging in, then ask
// the server to move the guest's answers into the account (it verifies the token).
const KEY = "eb:guest-token";

/** Call just before a log-in attempt. Does nothing unless the current user is a guest. */
export async function rememberGuest() {
  try {
    const { data } = await createClient().auth.getSession();
    const session = data.session;
    if (session?.user.is_anonymous) localStorage.setItem(KEY, session.access_token);
  } catch {
    // Not critical: the guest's answers just stay with the guest.
  }
}

let inFlight = false;

/** Called once the user is signed in to a saved account. */
export async function claimGuestAnswers() {
  let token: string | null = null;
  try {
    token = localStorage.getItem(KEY);
  } catch {
    return;
  }
  if (!token || inFlight) return;
  inFlight = true;
  try {
    const res = await fetch("/api/account/claim-guest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guestToken: token }),
    });
    // 4xx means the token is unusable (expired, not a guest, same user): don't retry forever.
    if (res.ok || (res.status >= 400 && res.status < 500)) localStorage.removeItem(KEY);
    if (res.ok) window.dispatchEvent(new Event("eb:guest-claimed"));
  } catch {
    // Network error: try again next time.
  } finally {
    inFlight = false;
  }
}
