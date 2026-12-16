"use client";
import AppButton from "./ui/AppButton";
import FormField from "./ui/FormField";
import Image from "next/image";
import { useEffect, useState } from "react";
import Price from "./Price";
import { hostedImage } from "../features/uploads/uploadImage";

type Artwork = {
  id: string;
  title: string;
  artist_name: string;
  image_url: string;
  price_cents: number;
  description: string;
};
function ArtworkImage({ item }: { item: Artwork }) {
  const [failed, setFailed] = useState(false);
  const src = item.image_url;
  if (failed || (!/^\/art\/[\w-]+\.svg$/.test(src) && !hostedImage(src)))
    return (
      <div className="grid aspect-[10/9] place-content-center bg-[var(--ah-subtle)] text-sm">
        Image unavailable
      </div>
    );
  return (
    <Image
      unoptimized
      width={600}
      height={540}
      src={src}
      alt={item.title}
      onError={() => setFailed(true)}
    />
  );
}
export default function Gallery({ browse = false }: { browse?: boolean }) {
  const [items, setItems] = useState<Artwork[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/artworks", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const rows: Artwork[] = await r.json();
        setItems(rows);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("failed");
      });
    return () => controller.abort();
  }, [attempt]);
  const matches = items.filter((item) =>
    (item.title + " " + item.artist_name)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <section id="collection" className="wrap">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        {browse ? <h1>Browse artworks</h1> : <h2>Featured artworks</h2>}
        <FormField
          type="search"
          placeholder="Search title or artist"
          label="Search artworks"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {status === "loading" && <p role="status">Loading artwork…</p>}
      {status === "failed" && (
        <div role="alert">
          The gallery could not load.{" "}
          <AppButton
            onPress={() => {
              setStatus("loading");
              setAttempt((n) => n + 1);
            }}
          >
            Retry
          </AppButton>
        </div>
      )}
      {status === "ready" && !matches.length && (
        <p role="status">
          {items.length
            ? "No matching artworks."
            : "No artworks published yet."}
        </p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
        {matches.map((item) => (
          <article key={item.id}>
            <ArtworkImage key={item.image_url} item={item} />
            <div className="p-4">
              <h3>{item.title}</h3>
              <p>{item.artist_name}</p>
              <Price cents={item.price_cents} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
