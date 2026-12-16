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
      <p>Dashboard tools are coming soon.</p>
      <div className="flex flex-wrap gap-4">
        <Link className="ah-button" href="/">
          Return home
        </Link>
        <SignOutButton />
      </div>
    </main>
  );
}
