import { requireDashboard } from "../../lib/auth/session";
export default async function Dashboard() {
  await requireDashboard();
  return (
    <main className="wrap info">
      <h1>Couldn’t check your session</h1>
      <a className="ah-button" href="/dashboard">
        Try again
      </a>
    </main>
  );
}
