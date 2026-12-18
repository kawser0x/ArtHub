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
    <main className="wrap info">
      <SessionRefresh />
      <p className="eyebrow">ArtHub</p>
      <h1>{dashboard.label}</h1>
      {role === "admin" && <Admin />}
      {role === "artist" && (
        <>
          <Studio />
          <History sales />
        </>
      )}
      {role === "user" && <History />}
      {role === "user" && (
        <Link className="ah-button mb-6" href="/dashboard/subscription">
          Plans &amp; billing
        </Link>
      )}
      <div className="flex flex-wrap gap-4">
        <Link className="ah-button" href="/dashboard/profile">
          Profile settings
        </Link>
        <Link className="ah-button" data-tone="secondary" href="/">
          Return home
        </Link>
        <SignOutButton />
      </div>
    </main>
  );
}
