import type { Signup } from "../../features/auth/registration";

export async function signUpEmail(signup: Signup): Promise<string | null> {
  try {
    const response = await fetch("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(signup),
      signal: AbortSignal.timeout(20000),
    });
    const body = await response.json().catch(() => null);
    if (response.ok && body?.user?.id) return null;
    if (response.status === 404)
      return "Registration is unavailable in the gallery demo. Use an ArtHub server with email enabled.";
    if (response.status === 429)
      return "Too many attempts. Wait a minute and try again.";
    if (body?.code === "MAIL_UNAVAILABLE")
      return "We couldn’t send the verification email. Please try again later.";
    if (body?.code === "INVALID_EMAIL")
      return "Check your email address and try again.";
    if (response.status === 400 || response.status === 422)
      return "Check your email address and password, then try again.";
    return "We couldn’t create your account. Please try again later.";
  } catch {
    return "We couldn’t reach ArtHub. Check your connection and try again.";
  }
}
