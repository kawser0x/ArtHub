import Link from "next/link";
import { read, type Results } from "../../../../lib/catalog";
import Gallery from "../../../../components/Gallery";
import ArtistAvatar from "./ArtistAvatar";
import "./artist.css";

type Profile = {
  id: string;
  name: string;
  image: string | null;
  works: number;
  available: number;
  categories: string[];
};

export default async function Artist({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; category?: string; sort?: string }>;
}) {
  const artist = await read<Profile>(
    "artists/" + encodeURIComponent((await params).id) + "?include=portfolio",
  );
  const raw = await searchParams;
  const page =
    typeof raw.page === "string" && /^[1-9]\d{0,7}$/.test(raw.page)
      ? Number(raw.page)
      : 1;
  const category =
    raw.category && artist.categories.includes(raw.category)
      ? raw.category
      : "";
  const sort =
    raw.sort === "price_asc" || raw.sort === "price_desc" ? raw.sort : "newest";
  const query = new URLSearchParams({ sort });
  if (category) query.set("category", category);
  const path = "/artists/" + artist.id;
  const data = await read<Results>(
    "artworks?artist=" + artist.id + "&page=" + page + "&" + query,
  );
  const pages = Math.ceil(data.total / data.pageSize);
  return (
    <div className="artist-page wrap">
      <nav className="shop-path" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href="/browse">Browse artworks</Link>{" "}
        / <span>Artist profile</span>
      </nav>
      <header className="artist-hero">
        <ArtistAvatar
          key={artist.image}
          name={artist.name}
          image={artist.image}
        />
        <div>
          <p className="eyebrow">Independent artist</p>
          <h1>{artist.name}</h1>
          <dl>
            <div>
              <dt>Artworks</dt>
              <dd>{artist.works}</dd>
            </div>
            <div>
              <dt>Available</dt>
              <dd>{artist.available}</dd>
            </div>
            <div>
              <dt>Categories</dt>
              <dd>{artist.categories.length}</dd>
            </div>
          </dl>
        </div>
        <svg
          viewBox="0 0 360 280"
          aria-hidden
          preserveAspectRatio="xMaxYMax meet"
        >
          <circle cx="225" cy="100" r="64" fill="#ffad79" />
          <path fill="#87b6a0" d="M0 280Q100 81 205 149T360 120V280Z" />
          <path fill="#44826d" d="M35 280Q150 181 243 193T360 165V280Z" />
          <path fill="#215c50" d="M104 280Q294 166 360 242V280Z" />
        </svg>
      </header>
      <section id="portfolio">
        <div className="artist-toolbar">
          <h2>
            Portfolio <small>{data.total}</small>
          </h2>
          <form key={query.toString()} action={path + "#portfolio"}>
            <select
              name="category"
              aria-label="Category"
              defaultValue={category}
            >
              <option value="">All categories</option>
              {artist.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select name="sort" aria-label="Sort by" defaultValue={sort}>
              <option value="newest">Newest first</option>
              <option value="price_asc">Price low to high</option>
              <option value="price_desc">Price high to low</option>
            </select>
            <button className="ah-button">Apply</button>
          </form>
        </div>
        {data.items.length ? (
          <Gallery items={data.items} />
        ) : (
          <p>
            No works on this page.{" "}
            <Link className="shop-link" href={path}>
              View all artworks
            </Link>
          </p>
        )}
        {pages > 1 && page <= pages && (
          <nav aria-label="Portfolio pages" className="artist-pages">
            {page > 1 && (
              <Link
                className="shop-link"
                href={path + "?" + query + "&page=" + (page - 1) + "#portfolio"}
              >
                Previous
              </Link>
            )}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages && (
              <Link
                className="shop-link"
                href={path + "?" + query + "&page=" + (page + 1) + "#portfolio"}
              >
                Next
              </Link>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
