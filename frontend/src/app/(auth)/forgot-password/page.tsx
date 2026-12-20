import RecoveryForm from "../../../features/auth/RecoveryForm";
import { redirectSignedIn } from "../../../lib/auth/session";

export const metadata = { title: "Forgot password — ArtHub" };
export default async function ForgotPassword() {
  await redirectSignedIn();
  return <RecoveryForm mode="request" />;
}
