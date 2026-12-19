"use client";
import Link from "next/link";

import Image from "next/image";
import { useState } from "react";
import Price from "./Price";
import { hostedImage } from "../features/uploads/uploadImage";

export type Artwork = {
  artist: string;
  category: string;
  stock: number;
  is_print?: boolean;
  created_at: string;
  upload_id?: string;
  id: string;
  title: string;
  artist_name: string;
  image_url: string;
  price_cents: number;
  description: string;
};
export function ArtworkImage({
  item,
}: {
  item: Pick<Artwork, "title" | "image_url">;
}) {
  const [failure, setFailure] = useState({ src: "", count: 0 });
  const src = item.image_url;
  const attempts = failure.src === src ? failure.count : 0;
  if (attempts > 1 || (!/^\/art\/[\w-]+\.svg$/.test(src) && !hostedImage(src)))
    return (
      <div className="grid aspect-[10/9] place-content-center bg-[var(--ah-subtle)] text-sm">
        Image unavailable
      </div>
    );
  return (
    <Image
      key={attempts}
      unoptimized
      width={600}
      height={540}
      src={src}
      alt={item.title}
      onError={() => setFailure({ src, count: attempts + 1 })}
    />
  );
}
export default function Gallery({
  items,
  featured = false,
}: {
  items: Artwork[];
  featured?: boolean;
}) {
  if (!items.length) return <p role="status">No artworks found.</p>;
  return (
    <div
      className={
        featured ? "shop-grid shop-featured" : "shop-grid catalog-grid"
      }
    >
      {items.map((item) => (
        <article key={item.id}>
          <Link
            className="block"
            aria-label={item.title}
            href={"/artworks/" + item.id}
          >
            <div className="shop-image">
              <ArtworkImage key={item.image_url} item={item} />
              <span>{item.is_print ? "Print" : "Original"}</span>
            </div>
            <h3>{item.title}</h3>
          </Link>
          <div className="shop-meta">
            <p>
              <Link
                className="hover:underline"
                href={"/artists/" + item.artist}
              >
                {item.artist_name}
              </Link>
            </p>
            <div>
              <Price cents={item.price_cents} />
              <small data-sold={!item.stock}>
                {item.stock
                  ? item.is_print
                    ? item.stock + " in stock"
                    : "Available"
                  : "Sold out"}
              </small>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
