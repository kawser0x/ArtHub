import RecoveryForm from "../../../features/auth/RecoveryForm";
import { redirectSignedIn } from "../../../lib/auth/session";

export const metadata = { title: "Reset password — ArtHub" };
export default async function ResetPassword() {
  await redirectSignedIn();
  return <RecoveryForm mode="reset" />;
}
