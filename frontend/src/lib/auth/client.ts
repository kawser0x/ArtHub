import type { Signup } from "../../features/auth/registration";

// A shared sender and listener prevents the initiating tab from redirecting twice.
export const sessionEvents =
  typeof window !== "undefined" && "BroadcastChannel" in window
    ? new BroadcastChannel("arthub.session")
    : null;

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

export async function resendVerification(
  email: string,
): Promise<{ error?: string; retryAfter?: number }> {
  try {
    const response = await fetch("/api/auth/send-verification-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 429) {
      const wait = Number(response.headers.get("Retry-After"));
      return {
        error: "Too many requests. Wait before trying again.",
        retryAfter: wait > 0 && Number.isFinite(wait) ? wait : 60,
      };
    }
    if (response.status === 404)
      return { error: "Email delivery is unavailable in the gallery demo." };
    if (response.ok && (await response.json()).status === true) return {};
    return {
      error: "We couldn’t send the verification email. Try again later.",
    };
  } catch {
    return {
      error: "We couldn’t reach ArtHub. Check your connection and try again.",
    };
  }
}

type LoginResult =
  { destination: string } | { error: string; unverified?: boolean };

export async function signIn(credentials?: {
  email: string;
  password: string;
}): Promise<LoginResult> {
  const google = !credentials;
  try {
    const response = await fetch(
      google ? "/api/auth/sign-in/social" : "/api/auth/sign-in/email",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          credentials ?? {
            provider: "google",
            callbackURL: "/dashboard",
            errorCallbackURL: "/login",
            disableRedirect: true,
          },
        ),
        signal: AbortSignal.timeout(20000),
      },
    );
    const body = await response.json().catch(() => null);
    if (response.ok) {
      if (!google && body?.user?.id) return { destination: "/dashboard" };
      if (google && typeof body?.url === "string") {
        const url = new URL(body.url);
        if (url.origin === "https://accounts.google.com")
          return { destination: url.href };
      }
    }
    if (response.status === 404)
      return {
        error: google
          ? "Google sign-in is unavailable on this server."
          : "Sign-in is unavailable in the gallery demo.",
      };
    if (response.status === 429)
      return { error: "Too many attempts. Please wait before trying again." };
    if (!google && body?.code === "EMAIL_NOT_VERIFIED")
      return {
        error: "Verify your email before signing in.",
        unverified: true,
      };
    if (!google && [400, 401, 403].includes(response.status))
      return { error: "Check your email and password and try again." };
    return {
      error: "Sign-in is unavailable right now. Please try again later.",
    };
  } catch {
    return {
      error: "Couldn’t connect to the sign-in service. Please try again.",
    };
  }
}

export function googleError(code?: string) {
  if (!code) return "";
  if (code === "access_denied") return "Google sign-in was canceled.";
  if (code === "account_not_linked")
    return "Use the original sign-in method for this email address.";
  return "Google sign-in failed. Please try again.";
}

export async function signOut() {
  try {
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(15000),
    });
    return response.ok && (await response.json()).success === true;
  } catch {
    return false;
  }
}
