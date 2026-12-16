"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import AppButton from "../../components/ui/AppButton";
import FormField from "../../components/ui/FormField";
import StatusBadge from "../../components/ui/StatusBadge";
import { resendVerification } from "../../lib/auth/client";
import { maskEmail } from "./registration";
import {
  readVerification,
  rememberVerification,
  secondsLeft,
  type Pending,
} from "./verification";

type State = "pending" | "expired" | "success" | "unavailable";
export default function VerifyEmailPanel({ initial }: { initial: State }) {
  const [state, setState] = useState(initial);
  const [pending, setPending] = useState<Pending | null>();
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setPending(readVerification(initial === "success"));
      setNow(Date.now());
    }, 0);
    return () => clearTimeout(timer);
  }, [initial]);
  const remaining = pending ? secondsLeft(pending.retryAt, now) : 0;
  useEffect(() => {
    if (!remaining) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [remaining, now]);

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || remaining) return;
    const email =
      pending?.email ??
      String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
      setError("Enter the email address you used to register.");
      return;
    }
    setBusy(true);
    setError("");
    setSent(false);
    const result = await resendVerification(email);
    setBusy(false);
    if (result.error) setError(result.error);
    else {
      setSent(true);
      setState("pending");
    }
    if (!result.error || result.retryAfter) {
      const next = rememberVerification(email, result.retryAfter);
      setPending(next);
      setNow(Date.now());
    }
  }

  if (state === "success")
    return (
      <section className="auth-instructions">
        <div>
          <StatusBadge status="success" label="Verified" />
        </div>
        <h1>Email verified</h1>
        <p>Your email address is confirmed. Your ArtHub account is ready.</p>
        <Link className="ah-button" href="/">
          Return to gallery
        </Link>
      </section>
    );
  const warning = state !== "pending";
  return (
    <section className="auth-instructions">
      <div>
        <StatusBadge
          status={warning ? "warning" : "info"}
          label={warning ? "Verification incomplete" : "Email verification"}
        />
      </div>
      <h1>
        {state === "expired"
          ? "Link expired or already used"
          : state === "unavailable"
            ? "Couldn’t check this link"
            : "Check your email"}
      </h1>
      {state === "expired" && (
        <p>If you haven’t verified your email yet, request a new link below.</p>
      )}
      {state === "unavailable" && (
        <p>
          Try opening the link again in a few minutes, or request another email.
        </p>
      )}
      {pending && (
        <p>
          {warning ? "Registered address" : "Look for a message from ArtHub at"}{" "}
          <strong>{maskEmail(pending.email)}</strong>
        </p>
      )}
      {!warning && (
        <p>
          Open the newest link within 15 minutes. If you don’t see the email,
          check your spam folder.
        </p>
      )}
      {pending === undefined ? (
        <p role="status">Loading…</p>
      ) : (
        <form method="post" noValidate onSubmit={resend}>
          {!pending && (
            <FormField
              label="Registered email address"
              name="email"
              type="email"
              autoComplete="email"
              required
              readOnly={busy}
            />
          )}
          {error && <p role="alert">{error}</p>}
          {sent && (
            <p role="status">
              If this account needs verification, a new link will arrive
              shortly.
            </p>
          )}
          <AppButton
            type="submit"
            isDisabled={remaining > 0}
            busyLabel={busy ? "Sending…" : undefined}
          >
            {remaining
              ? `Resend in ${remaining}s`
              : "Resend verification email"}
          </AppButton>
          {pending && (
            <AppButton
              type="button"
              variant="quiet"
              isDisabled={busy || remaining > 0}
              onPress={() => {
                setPending(null);
                setError("");
                setSent(false);
              }}
            >
              Use another email
            </AppButton>
          )}
        </form>
      )}
    </section>
  );
}
