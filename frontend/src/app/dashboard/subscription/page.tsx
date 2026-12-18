import Link from "next/link";
import { requireDashboard } from "../../../lib/auth/session";
import SessionUnavailable from "../../../features/auth/SessionUnavailable";
import Plans from "./Plans";
export default async function Subscription() {
  if (!(await requireDashboard("/dashboard/user")))
    return <SessionUnavailable />;
  return (
    <main className="wrap py-12">
      <Link className="underline" href="/dashboard/user">
        ← Buyer dashboard
      </Link>
      <h1>Membership</h1>
      <p className="intro">
        Plans set how many artworks you can purchase each month. Artwork prices
        are separate.
      </p>
      <Plans />
    </main>
  );
}
