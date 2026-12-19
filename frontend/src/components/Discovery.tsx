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
    <section id="collection" className="wrap shop-discovery">
      {!!data.categories.length && (
        <div className="shop-categories">
          <h2>Explore by category</h2>
          {data.categories.map((c) => (
            <Link
              key={c}
              href={{ pathname: "/browse", query: { category: c } }}
            >
              {c}
            </Link>
          ))}
        </div>
      )}
      <div className="shop-heading">
        <h2>Featured artworks</h2>
        <Link className="shop-link" href="/browse">
          View all →
        </Link>
      </div>
      <Gallery items={data.featured} featured />
      <div className="shop-heading">
        <h2>Top artists</h2>
      </div>
      {!data.artists.length && (
        <p>Artist rankings will appear after the first sale.</p>
      )}
      <ol className="grid gap-4 md:grid-cols-3">
        {data.artists.map((a, i) => (
          <li key={a.id}>
            <Link className="shop-artist" href={"/artists/" + a.id}>
              <span aria-hidden="true">0{i + 1}</span>
              <div>
                <h3>{a.name}</h3>
                <small>
                  {a.sales} {a.sales === 1 ? "sale" : "sales"}
                </small>
              </div>
              <span aria-hidden="true">↗</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
