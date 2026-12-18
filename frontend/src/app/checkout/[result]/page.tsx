import { notFound, redirect } from "next/navigation";
import { requireProfile } from "../../../lib/auth/session";
import SessionUnavailable from "../../../features/auth/SessionUnavailable";
import Status from "../Status";
export default async function Checkout({
  params,
  searchParams,
}: {
  params: Promise<{ result: string }>;
  searchParams: Promise<{ checkout?: string }>;
}) {
  const { result } = await params;
  const { checkout } = await searchParams;
  if (
    !["return", "cancel"].includes(result) ||
    typeof checkout !== "string" ||
    !checkout
  )
    notFound();
  const session = await requireProfile();
  if (!session) return <SessionUnavailable />;
  if (session.profile.role !== "buyer") redirect(session.dashboard.href);
  return (
    <Status
      key={checkout}
      id={checkout}
      cancel={result === "cancel"}
      buyer={session.profile.id}
    />
  );
}
