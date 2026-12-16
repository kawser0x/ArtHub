import { cookies } from "next/headers";
import VerifyEmailPanel from "../../../features/auth/VerifyEmailPanel";

export const metadata = {
  title: "Verify your email — ArtHub",
  referrer: "no-referrer" as const,
};
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { result } = await searchParams;
  const receipt = (await cookies()).get("arthub-verification")?.value;
  const state = !result
    ? "pending"
    : result === "unavailable"
      ? "unavailable"
      : result === receipt
        ? "success"
        : "expired";
  return <VerifyEmailPanel key={state} initial={state} />;
}
