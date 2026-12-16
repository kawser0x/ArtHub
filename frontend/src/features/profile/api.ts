export type Profile = {
  id: string;
  name: string;
  email: string;
  role: "artist" | "buyer" | "admin";
  image: string | null;
  hasPassword: boolean;
};

async function update(path: string, method: string, body: object) {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => null);
  if (response.status === 401)
    throw new Error("Your session has expired. Sign in again.");
  if (response.status === 429)
    throw new Error("Too many attempts. Please wait before trying again.");
  if (data?.code === "INVALID_PASSWORD")
    throw new Error("The current password is incorrect.");
  if (data?.code === "CREDENTIAL_ACCOUNT_NOT_FOUND")
    throw new Error("Manage your password through Google.");
  if (response.status === 404)
    throw new Error(
      "The selected avatar is unavailable. Upload another image.",
    );
  if (!response.ok || !data)
    throw new Error("Couldn’t save your changes. Please try again.");
  return data;
}

export async function saveProfile(
  name: string,
  avatarUploadId?: string | null,
): Promise<Pick<Profile, "name" | "image">> {
  return update("/api/me", "PATCH", { name, avatarUploadId });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
) {
  await update("/api/auth/change-password", "POST", {
    currentPassword,
    newPassword,
    revokeOtherSessions: true,
  });
}

export function saveError(error: unknown) {
  return error instanceof Error && error.constructor === Error
    ? error.message
    : "Connection interrupted. Check your connection and try again.";
}
