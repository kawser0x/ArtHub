"use client";
import { useState, type FormEvent } from "react";
import AppButton from "../../components/ui/AppButton";
import FormField from "../../components/ui/FormField";
import { changePassword, saveError } from "./api";

export default function PasswordForm() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const current = String(data.get("currentPassword"));
    const next = String(data.get("newPassword"));
    setSuccess(false);
    if (next.length < 8 || next.length > 128)
      return setError("Use 8 to 128 characters for the new password.");
    if (current === next)
      return setError(
        "Choose a password different from your current password.",
      );
    if (next !== data.get("confirmation"))
      return setError("The new passwords don’t match.");
    setBusy(true);
    setError("");
    try {
      await changePassword(current, next);
      form.reset();
      setVisible(false);
      setSuccess(true);
    } catch (err) {
      setError(saveError(err));
    } finally {
      setBusy(false);
    }
  }
  const type = visible ? "text" : "password";
  return (
    <form
      className="profile-card"
      method="post"
      onSubmit={submit}
      aria-labelledby="password-heading"
      onChange={() => {
        setError("");
        setSuccess(false);
      }}
    >
      <h2 id="password-heading">Change password</h2>
      <p>Changing your password signs you out on other devices.</p>
      <FormField
        type={type}
        name="currentPassword"
        label="Current password"
        autoComplete="current-password"
        required
        readOnly={busy}
      />
      <FormField
        type={type}
        name="newPassword"
        label="New password"
        autoComplete="new-password"
        required
        hint="Use 8 to 128 characters."
        readOnly={busy}
      />
      <FormField
        type={type}
        name="confirmation"
        label="Confirm new password"
        autoComplete="new-password"
        required
        readOnly={busy}
      />
      <label className="profile-toggle">
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => setVisible(event.target.checked)}
        />
        Show passwords
      </label>
      {error && <p role="alert">{error}</p>}
      {success && (
        <p role="status">Password updated. You’re still signed in here.</p>
      )}
      <AppButton
        type="submit"
        variant="secondary"
        busyLabel={busy ? "Updating…" : undefined}
      >
        Update password
      </AppButton>
    </form>
  );
}
