import Studio from "../../../../../components/Studio";
import { requireDashboard } from "../../../../../lib/auth/session";
import SessionUnavailable from "../../../../../features/auth/SessionUnavailable";
export default async function Edit({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await requireDashboard("/dashboard/artist")))
    return <SessionUnavailable />;
  return (
    <main className="wrap py-12">
      <Studio editId={(await params).id} />
    </main>
  );
}
