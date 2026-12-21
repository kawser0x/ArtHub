"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import AppButton from "../../components/ui/AppButton";
import FormField from "../../components/ui/FormField";

export default function RecoveryForm({ mode }: { mode: "request" | "reset" }) {
  const request = mode === "request";
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const address = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (request || !address.current || address.current.value) return;
    try {
      address.current.value = sessionStorage.getItem("arthub.resetEmail") ?? "";
      sessionStorage.removeItem("arthub.resetEmail");
    } catch {
      // Manual entry also works when storage is blocked.
    }
  }, [request]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email") ?? "").trim();
    const token = String(fields.get("token") ?? "").trim();
    const newPassword = String(fields.get("password") ?? "");
    if (!request) {
      if (!/^\d{6}$/.test(token))
        return setError("Enter the six-digit code from your email.");
      if (newPassword.length < 8 || newPassword.length > 128)
        return setError("Use 8 to 128 characters for your password.");
      if (fields.get("confirmation") !== newPassword)
        return setError("The passwords don’t match.");
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        request
          ? "/api/auth/request-password-reset"
          : "/api/auth/reset-password",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            request ? { email } : { email, token, newPassword },
          ),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 429)
        setError("Too many requests. Please wait before trying again.");
      else if (response.ok && (await response.json()).status === true) {
        form.reset();
        if (request) {
          try {
            sessionStorage.setItem("arthub.resetEmail", email);
          } catch {
            // The reset page accepts a manually entered email.
          }
          router.replace("/reset-password");
          return;
        }
        setDone(true);
      } else if (response.status === 400 || response.status === 422) {
        setError(
          request
            ? "Check your email address and try again."
            : "This code is invalid or expired. Check the code or request a new one.",
        );
      } else
        setError(
          "Password recovery is unavailable right now. Please try again later.",
        );
    } catch {
      setError(
        "Couldn’t confirm the request. Check your connection and try again.",
      );
    }
    setBusy(false);
  }
  if (done)
    return (
      <section className="auth-instructions" role="status">
        <p className="eyebrow">Account recovery</p>
        <h1>Password updated</h1>
        <p>
          Your previous sessions have ended. Sign in with your new password.
        </p>
        <Link href="/login" className="ah-button">
          Sign in
        </Link>
      </section>
    );
  return (
    <>
      <p className="eyebrow">Account recovery · {request ? "01" : "02"} / 02</p>
      <h1>{request ? "Forgot password?" : "Reset password"}</h1>
      <p className="auth-lead">
        {request
          ? "Enter your sign-in email. If you have a password account, we’ll send a six-digit reset code."
          : "Check your inbox and spam folder. Use the latest six-digit reset code within 15 minutes."}
      </p>
      <form method="post" onSubmit={submit} onChange={() => setError("")}>
        <FormField
          ref={address}
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          readOnly={busy}
          required
        />
        {!request && (
          <>
            <FormField
              label="Reset code"
              name="token"
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="6-digit code"
              readOnly={busy}
              required
            />
            <FormField
              label="New password"
              name="password"
              autoComplete="new-password"
              type={visible ? "text" : "password"}
              hint="Use 8 to 128 characters."
              readOnly={busy}
              required
            />
            <FormField
              label="Confirm new password"
              name="confirmation"
              autoComplete="new-password"
              type={visible ? "text" : "password"}
              readOnly={busy}
              required
            />
            <label className="show-password">
              <input
                type="checkbox"
                checked={visible}
                onChange={(e) => setVisible(e.target.checked)}
              />
              Show passwords
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <AppButton
          type="submit"
          busyLabel={busy ? (request ? "Sending…" : "Updating…") : undefined}
        >
          {request ? "Send reset code" : "Reset password"}
        </AppButton>
      </form>
      <div className="auth-switch auth-recovery">
        <Link
          className="auth-link"
          href={request ? "/reset-password" : "/forgot-password"}
        >
          {request ? "I already have a code" : "Request a new code"}
        </Link>
        <Link className="auth-link" href="/login">
          Back to sign in
        </Link>
      </div>
    </>
  );
}
