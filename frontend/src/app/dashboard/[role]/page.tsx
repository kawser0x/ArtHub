import Admin from "../../../components/Admin";
import History from "../../../components/History";
import Studio from "../../../components/Studio";
import SessionUnavailable from "../../../features/auth/SessionUnavailable";
import Link from "next/link";
import { requireDashboard } from "../../../lib/auth/session";
import SessionRefresh from "../../../features/auth/SessionRefresh";
import SignOutButton from "../../../features/auth/SignOutButton";

export default async function DashboardEntry({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role } = await params;
  const dashboard = await requireDashboard("/dashboard/" + role);
  if (!dashboard) return <SessionUnavailable />;
  return (
    <main
      className={role === "admin" ? "wrap info" : "wrap info member-dashboard"}
    >
      <SessionRefresh />
      <p className="eyebrow">ArtHub</p>
      <h1>{dashboard.label}</h1>
      {role === "admin" && <Admin />}
      {role === "artist" && (
        <History sales>
          <Studio />
        </History>
      )}
      {role === "user" && <History />}
      <div className="account-actions flex flex-wrap gap-4">
        {role === "admin" && (
          <Link className="ah-button" href="/dashboard/profile">
            Profile settings
          </Link>
        )}
        <Link className="ah-button" data-tone="secondary" href="/">
          Return home
        </Link>
        <SignOutButton />
      </div>
    </main>
  );
}
