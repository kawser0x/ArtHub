import RegisterForm from "../../../features/auth/RegisterForm";
import { redirectSignedIn } from "../../../lib/auth/session";
export const metadata = { title: "Create an account — ArtHub" };
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  await redirectSignedIn();
  const artist = (await searchParams).role === "artist";
  return <RegisterForm key={artist ? "artist" : "buyer"} artist={artist} />;
}
