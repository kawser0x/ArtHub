import ImagePicker from "../../../features/uploads/ImagePicker";
import SessionUnavailable from "../../../features/auth/SessionUnavailable";
import Link from "next/link";
import { requireDashboard } from "../../../lib/auth/session";
import SessionRefresh from "../../../features/auth/SessionRefresh";
import SignOutButton from "../../../features/auth/SignOutButton";

export default async function DashboardEntry({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role } = await params;
  const dashboard = await requireDashboard("/dashboard/" + role);
  if (!dashboard) return <SessionUnavailable />;
  return (
    <main className="wrap info">
      <SessionRefresh />
      <p className="eyebrow">ArtHub</p>
      <h1>{dashboard.label}</h1>
      <p>
        Prepare images for your profile or listings. Uploads are public and do
        not update your profile or publish a listing.
      </p>
      <div className="upload-grid">
        <ImagePicker purpose="avatar" name="avatarUploadId" />
        {role === "artist" && <ImagePicker purpose="artwork" />}
      </div>
      <div className="flex flex-wrap gap-4">
        <Link className="ah-button" href="/">
          Return home
        </Link>
        <SignOutButton />
      </div>
    </main>
  );
}
