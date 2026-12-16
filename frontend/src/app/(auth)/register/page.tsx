import RegisterForm from "../../../features/auth/RegisterForm";
import { redirectSignedIn } from "../../../lib/auth/session";
export const metadata = { title: "Create an account — ArtHub" };
export default async function RegisterPage() {
  await redirectSignedIn();
  return <RegisterForm />;
}
