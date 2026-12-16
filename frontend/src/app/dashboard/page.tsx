import SessionUnavailable from "../../features/auth/SessionUnavailable";
import { requireDashboard } from "../../lib/auth/session";
export default async function Dashboard() {
  await requireDashboard();
  return <SessionUnavailable />;
}
