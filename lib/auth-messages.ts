// Friendly messages for Supabase Auth errors. Raw error details never reach the user.

export const PASSWORD_MIN = 8;

export function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

type AuthErrorLike = { status?: number; code?: string; message?: string };
type Context = "create" | "login" | "link" | "forgot" | "password";

export function friendlyAuthError(error: AuthErrorLike, context: Context): string {
  const code = error.code ?? "";
  const text = `${code} ${error.message ?? ""}`.toLowerCase();

  if (code === "over_email_send_rate_limit" || text.includes("email rate limit")) {
    return context === "create"
      ? "We can't send confirmation emails right now (we've hit our hourly email limit). Please try again in an hour. Your answers are safe on this device."
      : "We can't send emails right now (we've hit our hourly email limit). Please try again in an hour, or log in with your password.";
  }
  if (error.status === 429 || text.includes("rate limit")) {
    return "Too many tries in a short time. Please wait a minute and try again.";
  }
  if (code === "email_exists" || code === "user_already_exists" || text.includes("already")) {
    return "That email already has an account. Choose “Log in” instead.";
  }
  if (code === "invalid_credentials") {
    return "That email and password don't match. Try again, or use “Email me a log-in link instead”.";
  }
  if (code === "email_not_confirmed") {
    return "Please confirm your email first. Look for our link in your inbox (and spam folder).";
  }
  if (code === "weak_password" || text.includes("password should")) {
    return `Please choose a stronger password: at least ${PASSWORD_MIN} characters, ideally a short phrase.`;
  }
  if (code === "same_password") return "That's already your password.";
  if (code === "reauthentication_needed" || code === "session_expired" || code === "session_not_found") {
    return "For your security, please log out and log in again, then change your password.";
  }
  if (code === "otp_disabled" || text.includes("signups not allowed")) {
    return "We couldn't find an account with that email. Choose “Create account” first.";
  }
  if (code === "email_address_invalid") return "Please enter a real email address.";
  return "Something went wrong. Please try again. Your answers are safe on this device.";
}
