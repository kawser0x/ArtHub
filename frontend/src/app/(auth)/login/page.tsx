import LoginForm from "../../../features/auth/LoginForm";
import { redirectSignedIn } from "../../../lib/auth/session";
export const metadata = { title: "Sign in — ArtHub" };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await redirectSignedIn();
  const { error } = await searchParams;
  return <LoginForm errorCode={error} />;
}
