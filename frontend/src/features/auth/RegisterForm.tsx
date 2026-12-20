"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { rememberVerification } from "./verification";
import { useRef, useState, type FormEvent } from "react";
import AppButton from "../../components/ui/AppButton";
import FormField from "../../components/ui/FormField";
import { signIn, signUpEmail } from "../../lib/auth/client";
import { validateSignup, type FieldErrors } from "./registration";

export default function RegisterForm({ artist = false }: { artist?: boolean }) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [buyer, setBuyer] = useState(!artist);
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const router = useRouter();
  const pending = useRef(false);

  async function registerWithGoogle() {
    if (pending.current || !buyer) return;
    pending.current = true;
    setBusy("google");
    setErrors({});
    setFailure(null);
    const result = await signIn();
    if ("destination" in result) {
      window.location.replace(result.destination);
      return;
    }
    pending.current = false;
    setBusy(null);
    setFailure(result.error);
  }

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
    setBusy("email");
    const message = await signUpEmail(result.signup);
    if (message) {
      pending.current = false;
      setBusy(null);
      setFailure(message);
      return;
    }
    rememberVerification(result.signup.email);
    router.replace("/verify-email");
  }

  return (
    <>
      <p className="eyebrow">Join ArtHub</p>
      <h1>Create your account</h1>
      <p className="auth-lead">Choose how you’d like to use ArtHub.</p>
      <form
        method="post"
        noValidate
        onSubmit={submit}
        onChange={(event) => {
          if (!(event.target instanceof HTMLInputElement) || !event.target.name)
            return;
          const name = event.target.name as keyof FieldErrors;
          if (name === "role") setBuyer(event.target.value === "buyer");
          setFailure(null);
          setErrors((previous) => ({
            ...previous,
            [name]: undefined,
            ...(name === "password" ? { confirmation: undefined } : {}),
          }));
        }}
      >
        <fieldset disabled={!!busy} className="auth-fields">
          <fieldset>
            <legend>Account type</legend>
            <div className="role-options">
              {(["buyer", "artist"] as const).map((role) => (
                <label key={role}>
                  <input
                    type="radio"
                    name="role"
                    value={role}
                    defaultChecked={role === (artist ? "artist" : "buyer")}
                  />
                  <span>
                    {role === "buyer" ? "Buyer" : "Artist"}
                    <small>
                      {role === "buyer" ? "Collect art" : "Publish art"}
                    </small>
                  </span>
                </label>
              ))}
            </div>
            {errors.role && <p role="alert">{errors.role}</p>}
          </fieldset>
          <FormField
            label="Full name"
            name="name"
            placeholder="Your full name"
            autoComplete="name"
            required
            error={errors.name}
          />
          <FormField
            label="Email address"
            name="email"
            placeholder="you@example.com"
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
          isDisabled={!!busy}
          busyLabel={busy === "email" ? "Creating account…" : undefined}
        >
          Create account
        </AppButton>
        {buyer && (
          <>
            <div className="auth-divider">or</div>
            <AppButton
              type="button"
              variant="google"
              isDisabled={!!busy}
              busyLabel={busy === "google" ? "Opening Google…" : undefined}
              onPress={() => void registerWithGoogle()}
            >
              Sign up with Google
            </AppButton>
          </>
        )}
      </form>
      <p className="auth-switch">
        Already have an account?{" "}
        <Link className="auth-link" href="/login">
          Sign in
        </Link>
      </p>
    </>
  );
}
