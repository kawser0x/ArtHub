export type Purpose = "avatar" | "artwork";
export type Upload = { uploadId: string; url: string; purpose: Purpose };

export function validateImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    return "Choose a JPEG, PNG or WebP image.";
  if (!file.size) return "This file is empty. Choose another image.";
  if (file.size > 5 * 1024 * 1024)
    return "Choose an image no larger than 5 MiB.";
  return null;
}

export function hostedImage(url: string) {
  try {
    const parsed = new URL(url);
    return (
      parsed.origin === "https://i.ibb.co" &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export async function uploadImage(
  file: File,
  purpose: Purpose,
  signal: AbortSignal,
): Promise<Upload> {
  const form = new FormData();
  form.set("purpose", purpose);
  form.set("image", file);
  const response = await fetch("/api/uploads", {
    method: "POST",
    body: form,
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(body?.error?.message || "Upload failed. Please try again.");
  if (
    typeof body?.uploadId !== "string" ||
    !body.uploadId ||
    body.purpose !== purpose ||
    !hostedImage(body.url)
  )
    throw new Error("The image host returned an invalid response.");
  return body;
}
