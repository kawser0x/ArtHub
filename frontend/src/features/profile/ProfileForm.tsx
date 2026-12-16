"use client";
import Image from "next/image";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import AppButton from "../../components/ui/AppButton";
import FormField from "../../components/ui/FormField";
import ImagePicker from "../uploads/ImagePicker";
import { hostedImage } from "../uploads/uploadImage";
import { saveProfile, saveError, type Profile } from "./api";

export default function ProfileForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [name, setName] = useState(profile.name);
  const [image, setImage] = useState(profile.image);
  const [broken, setBroken] = useState(false);
  const [avatar, setAvatar] = useState<string | null>();
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pickerKey, setPickerKey] = useState(0);
  const invalid = !name.trim() || name.trim().length > 120;
  function resetMessage() {
    setError("");
    setSaved(false);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || busy || invalid) return;
    resetMessage();
    setBusy(true);
    try {
      const updated = await saveProfile(name.trim(), avatar);
      setName(updated.name);
      setImage(updated.image);
      setBroken(false);
      setAvatar(undefined);
      setPickerKey((k) => k + 1);
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(saveError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="profile-card"
      method="post"
      onSubmit={submit}
      aria-labelledby="details"
    >
      <h2 id="details">Personal details</h2>
      <div className="profile-identity">
        {image && hostedImage(image) && !broken && avatar !== null ? (
          <Image
            unoptimized
            src={image}
            alt="Current avatar"
            width={64}
            height={64}
            onError={() => setBroken(true)}
          />
        ) : (
          <span className="profile-initial" aria-hidden>
            {Array.from(name.trim())[0]?.toUpperCase() || "?"}
          </span>
        )}
        <div>
          <strong>{profile.email}</strong>
          <p className="capitalize">{profile.role}</p>
        </div>
      </div>
      <FormField
        label="Full name"
        name="name"
        autoComplete="name"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          resetMessage();
        }}
        required
        readOnly={busy}
        error={invalid ? "Enter a name with 1 to 120 characters." : undefined}
      />
      <fieldset className="min-w-0" disabled={busy}>
        <ImagePicker
          key={pickerKey}
          purpose="avatar"
          name="avatarUploadId"
          onChange={(value, waiting) => {
            setAvatar(value?.uploadId);
            setPending(waiting);
            resetMessage();
          }}
        />
      </fieldset>
      {pending && <p>Upload or clear the selected image before saving.</p>}
      {image && !avatar && !pending && (
        <label className="profile-toggle">
          <input
            type="checkbox"
            disabled={busy}
            checked={avatar === null}
            onChange={(event) => {
              setAvatar(event.target.checked ? null : undefined);
              resetMessage();
            }}
          />
          Remove current avatar
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Profile saved.</p>}
      <AppButton
        type="submit"
        isDisabled={invalid || pending || busy}
        busyLabel={busy ? "Saving…" : undefined}
      >
        Save profile
      </AppButton>
    </form>
  );
}
