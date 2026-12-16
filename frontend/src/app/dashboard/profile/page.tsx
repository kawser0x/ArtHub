import Link from "next/link";
import { requireProfile } from "../../../lib/auth/session";
import SessionRefresh from "../../../features/auth/SessionRefresh";
import SessionUnavailable from "../../../features/auth/SessionUnavailable";
import SignOutButton from "../../../features/auth/SignOutButton";
import ProfileForm from "../../../features/profile/ProfileForm";
import PasswordForm from "../../../features/profile/PasswordForm";
import "./profile.css";

export const metadata = { title: "Profile settings — ArtHub" };
export default async function ProfilePage() {
  const session = await requireProfile();
  if (!session) return <SessionUnavailable />;
  const { dashboard, profile } = session;
  return (
    <main className="wrap profile-page">
      <SessionRefresh />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={dashboard.href} className="profile-back">
          ← {dashboard.label}
        </Link>
        <SignOutButton />
      </div>
      <h1>Profile settings</h1>
      <div className="profile-grid" key={profile.id}>
        <ProfileForm profile={profile} />
        {profile.hasPassword ? (
          <PasswordForm />
        ) : (
          <section className="profile-card">
            <h2>Sign-in method</h2>
            <p>
              You sign in with Google. Manage your password in your Google
              Account.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
