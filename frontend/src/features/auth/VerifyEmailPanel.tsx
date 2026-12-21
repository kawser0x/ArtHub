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
  const [manualEmail, setManualEmail] = useState("");
  const email = pending?.email ?? manualEmail.trim();
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [checking, setChecking] = useState(false);
  const [localInbox, setLocalInbox] = useState(false);
  useEffect(() => {
    if (initial === "success") return;
    const controller = new AbortController();
    fetch("/api/auth/verification-mode", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data) => setLocalInbox(data.localInbox === true))
      .catch(() => {});
    return () => controller.abort();
  }, [initial]);
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email || checking || busy) return;
    const code = String(
      new FormData(event.currentTarget).get("code") ?? "",
    ).trim();
    setChecking(true);
    setError("");
    setSent(false);
    try {
      const response = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok && (await response.json()).status === true) {
        readVerification(true);
        setState("success");
      } else if (response.status === 429)
        setError("Too many attempts. Please wait before trying again.");
      else if (response.status === 400)
        setError(
          "Invalid or expired code. Use the newest email or request another.",
        );
      else setError("Verification is unavailable. Try again shortly.");
    } catch {
      setError("Couldn’t verify your code. Check your connection and retry.");
    } finally {
      setChecking(false);
    }
  }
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
    if (busy || checking || remaining) return;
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
        <Link className="ah-button" href="/login">
          Sign in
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
          Enter the six-digit code or open the link in the newest email within
          15 minutes.
          {!localInbox && " Check your spam folder if it hasn’t arrived."}
        </p>
      )}
      {localInbox && (
        <p role="status">
          Local testing only. Emails go to{" "}
          <a
            className="auth-link"
            href="http://127.0.0.1:8025/"
            target="_blank"
            rel="noreferrer"
          >
            Mailpit
          </a>{" "}
          instead of your personal inbox.
        </p>
      )}
      {pending !== undefined && (
        <form onSubmit={verify} method="post">
          {!pending && (
            <FormField
              label="Registered email address"
              name="email"
              type="email"
              autoComplete="email"
              value={manualEmail}
              onChange={(event) => setManualEmail(event.target.value)}
              required
              readOnly={busy || checking}
            />
          )}
          <FormField
            label="Verification code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="6-digit code"
            readOnly={checking || busy}
            required
          />
          <AppButton
            type="submit"
            isDisabled={busy}
            busyLabel={checking ? "Verifying…" : undefined}
          >
            Verify email
          </AppButton>
        </form>
      )}
      {pending === undefined ? (
        <p role="status">Loading…</p>
      ) : (
        <form method="post" noValidate onSubmit={resend}>
          {error && <p role="alert">{error}</p>}
          {sent && (
            <p role="status">
              If this account needs verification, a new code and link will
              arrive shortly.
            </p>
          )}
          <AppButton
            type="submit"
            variant="secondary"
            isDisabled={checking || remaining > 0}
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
              isDisabled={busy || checking}
              onPress={() => {
                readVerification(true);
                setManualEmail("");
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
