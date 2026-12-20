"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import AppButton from "../../components/ui/AppButton";
import FormField from "../../components/ui/FormField";
import { googleError, signIn } from "../../lib/auth/client";
import { readVerification, rememberVerification } from "./verification";

export default function LoginForm({ errorCode }: { errorCode?: string }) {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(googleError(errorCode));
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState<"email" | "google" | null>(null);

  async function login(credentials?: { email: string; password: string }) {
    if (busy) return;
    setBusy(credentials ? "email" : "google");
    setError("");
    setUnverified(false);
    const result = await signIn(credentials);
    if ("destination" in result) {
      window.location.replace(result.destination);
      return;
    }
    if (result.unverified && credentials) {
      if (readVerification()?.email !== credentials.email)
        rememberVerification(credentials.email, 0);
      setUnverified(true);
    }
    setError(result.error);
    setBusy(null);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void login({
      email: String(data.get("email")).trim(),
      password: String(data.get("password")),
    });
  }

  return (
    <>
      <p className="eyebrow">Welcome back</p>
      <h1>Sign in to ArtHub</h1>
      <p className="auth-lead">Continue to your collection or artist studio.</p>
      <form method="post" onSubmit={submit}>
        <FormField
          label="Email address"
          name="email"
          placeholder="you@example.com"
          type="email"
          autoComplete="email"
          required
          readOnly={!!busy}
        />
        <FormField
          label="Password"
          name="password"
          placeholder="Enter your password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          required
          readOnly={!!busy}
        />
        <div className="auth-options">
          <label className="show-password">
            <input
              type="checkbox"
              checked={visible}
              onChange={(event) => setVisible(event.target.checked)}
            />
            Show password
          </label>
          <Link href="/forgot-password" className="auth-link">
            Forgot password?
          </Link>
        </div>
        {error && (
          <p role="alert">
            {error}{" "}
            {unverified && (
              <Link href="/verify-email" className="auth-link">
                Check verification options
              </Link>
            )}
          </p>
        )}
        <AppButton
          type="submit"
          isDisabled={!!busy}
          busyLabel={busy === "email" ? "Signing in…" : undefined}
        >
          Sign in
        </AppButton>
        <div className="auth-divider">or</div>
        <AppButton
          type="button"
          variant="google"
          isDisabled={!!busy}
          busyLabel={busy === "google" ? "Opening Google…" : undefined}
          onPress={() => void login()}
        >
          Continue with Google
        </AppButton>
      </form>
      <p className="auth-switch">
        New to ArtHub?{" "}
        <Link className="auth-link" href="/register">
          Create an account
        </Link>
      </p>
    </>
  );
}
