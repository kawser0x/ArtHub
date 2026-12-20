"use client";
import Image from "next/image";
import { useState } from "react";
import { hostedImage } from "../../../../features/uploads/uploadImage";

export default function ArtistAvatar({
  name,
  image,
}: {
  name: string;
  image: string | null;
}) {
  const [broken, setBroken] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  return (
    <div className="artist-avatar" aria-hidden>
      {image && hostedImage(image) && !broken ? (
        <Image
          unoptimized
          src={image}
          alt=""
          width={128}
          height={128}
          onError={() => setBroken(true)}
        />
      ) : (
        initials
      )}
    </div>
  );
}
