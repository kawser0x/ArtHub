"use client";
import { useState } from "react";
import AppButton from "../../components/ui/AppButton";
import { signOut } from "../../lib/auth/client";

export default function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function logout() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    if (!(await signOut())) {
      setBusy(false);
      setFailed(true);
      return;
    }
    if ("BroadcastChannel" in window) {
      const channel = new BroadcastChannel("arthub.session");
      channel.postMessage("logout");
      channel.close();
    }
    window.location.replace("/login");
  }
  return (
    <div className="logout">
      <AppButton
        variant="secondary"
        busyLabel={busy ? "Signing out…" : undefined}
        onPress={logout}
      >
        Sign out
      </AppButton>
      {failed && <p role="alert">Couldn’t sign out. Please retry.</p>}
    </div>
  );
}
