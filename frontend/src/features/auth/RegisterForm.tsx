"use client";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import AppButton from "../../components/ui/AppButton";
import FormField from "../../components/ui/FormField";
import { signUpEmail } from "../../lib/auth/client";
import { maskEmail, validateSignup, type FieldErrors } from "./registration";

export default function RegisterForm() {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [destination, setDestination] = useState("");
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const result = validateSignup(new FormData(form));
    setFailure(null);
    setErrors(result.errors ?? {});
    if (result.errors) {
      form
        .querySelector<HTMLInputElement>(
          `input[name="${Object.keys(result.errors)[0]}"]`,
        )
        ?.focus();
      return;
    }
    pending.current = true;
    setBusy(true);
    const message = await signUpEmail(result.signup);
    pending.current = false;
    setBusy(false);
    if (message) setFailure(message);
    else setDestination(maskEmail(result.signup.email));
  }

  if (destination)
    return (
      <section className="auth-instructions">
        <h1
          tabIndex={-1}
          ref={(heading) => {
            heading?.focus();
          }}
        >
          Check your email
        </h1>
        <p>
          Look for a message from ArtHub at <strong>{destination}</strong>. Open
          the verification link within 15 minutes to confirm your account.
        </p>
        <p>If you don’t see it, check your spam folder.</p>
        <Link href="/" className="ah-button">
          Return to gallery
        </Link>
      </section>
    );

  return (
    <>
      <h1>Create your account</h1>
      <form
        method="post"
        noValidate
        onSubmit={submit}
        onChange={(event) => {
          if (!(event.target instanceof HTMLInputElement) || !event.target.name)
            return;
          const name = event.target.name as keyof FieldErrors;
          setFailure(null);
          setErrors((previous) => ({
            ...previous,
            [name]: undefined,
            ...(name === "password" ? { confirmation: undefined } : {}),
          }));
        }}
      >
        <fieldset disabled={busy} className="auth-fields">
          <fieldset>
            <legend>Account type</legend>
            <div className="role-options">
              {(["buyer", "artist"] as const).map((role) => (
                <label key={role}>
                  <input
                    type="radio"
                    name="role"
                    value={role}
                    defaultChecked={role === "buyer"}
                  />
                  <span>{role === "buyer" ? "Buyer" : "Artist"}</span>
                </label>
              ))}
            </div>
            {errors.role && <p role="alert">{errors.role}</p>}
          </fieldset>
          <FormField
            label="Full name"
            name="name"
            autoComplete="name"
            required
            error={errors.name}
          />
          <FormField
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            required
            error={errors.email}
          />
          <FormField
            label="Password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            hint="Use 8 to 128 characters."
            required
            error={errors.password}
          />
          <FormField
            label="Confirm password"
            name="confirmation"
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            required
            error={errors.confirmation}
          />
          <label className="show-password">
            <input
              type="checkbox"
              checked={visible}
              onChange={(event) => setVisible(event.target.checked)}
            />
            Show passwords
          </label>
        </fieldset>
        {failure && <p role="alert">{failure}</p>}
        <AppButton
          type="submit"
          busyLabel={busy ? "Creating account…" : undefined}
        >
          Create account
        </AppButton>
      </form>
    </>
  );
}
