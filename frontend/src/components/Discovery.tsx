import Link from "next/link";
import Gallery, { type Artwork } from "./Gallery";
import { read } from "../lib/catalog";
export default async function Discovery() {
  const data = await read<{
    featured: Artwork[];
    artists: { id: string; name: string; sales: number }[];
    categories: string[];
  }>("discovery");
  return (
    <section id="collection" className="wrap space-y-8">
      <div className="flex flex-wrap justify-between gap-4">
        <h2>Featured artworks</h2>
        <Link className="ah-button" data-tone="quiet" href="/browse">
          View all →
        </Link>
        <form action="/browse" className="market flex gap-2">
          <input
            aria-label="Search artworks"
            type="search"
            name="q"
            maxLength={120}
            placeholder="Search title or artist"
          />
          <button className="ah-button">Search</button>
        </form>
      </div>
      <Gallery items={data.featured} featured />
      <h2>Explore by category</h2>
      <div className="flex gap-3 flex-wrap">
        {data.categories.map((c) => (
          <Link
            className="ah-button"
            data-tone="secondary"
            key={c}
            href={{ pathname: "/browse", query: { category: c } }}
          >
            {c}
          </Link>
        ))}
      </div>
      <h2>Top artists</h2>
      {!data.artists.length && (
        <p>Artist rankings will appear after the first sale.</p>
      )}
      <ol className="grid gap-4 md:grid-cols-3">
        {data.artists.map((a, i) => (
          <li key={a.id}>
            <Link className="market-panel block" href={"/artists/" + a.id}>
              <span className="eyebrow">
                0{i + 1} · {a.sales} {a.sales === 1 ? "sale" : "sales"}
              </span>
              <h3>{a.name}</h3>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
