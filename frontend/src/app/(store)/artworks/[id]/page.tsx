import Buy from "../../../../components/Buy";
import Comments from "../../../../components/Comments";
import Link from "next/link";
import { read } from "../../../../lib/catalog";
import { sessionProfile } from "../../../../lib/auth/session";
import type { Artwork } from "../../../../components/Gallery";
import ArtworkViewer from "../../../../components/ArtworkViewer";
import { Remove } from "../../../../components/Studio";
import Price from "../../../../components/Price";
export default async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [item, session] = await Promise.all([
    read<Artwork>("artworks/" + encodeURIComponent(id)),
    sessionProfile(),
  ]);
  const profile = session && session !== "unavailable" ? session.profile : null;
  const owner = profile?.role === "artist" && profile.id === item.artist;
  return (
    <>
      <nav className="wrap shop-path" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href="/browse">Browse artworks</Link>{" "}
        / <span>{item.title}</span>
      </nav>
      <section className="wrap shop-detail">
        <ArtworkViewer item={item} />
        <div className="shop-copy">
          <p className="eyebrow">
            {item.is_print ? "Print" : "Original"} · {item.category}
          </p>
          <h1>{item.title}</h1>
          <Link className="shop-artist-link" href={"/artists/" + item.artist}>
            <span aria-hidden="true">
              {item.artist_name.slice(0, 1).toUpperCase()}
            </span>
            {item.artist_name} <span aria-hidden="true">↗</span>
          </Link>
          <div className="shop-price">
            <Price cents={item.price_cents} />
            <span data-sold={!item.stock}>
              {item.stock ? item.stock + " in stock" : "Sold out"}
            </span>
          </div>
          <div className="shop-actions">
            {item.stock > 0 &&
              profile?.role === "buyer" &&
              profile.id !== item.artist && (
                <Buy item={item} buyer={profile.id} />
              )}
            {item.stock > 0 && !profile && (
              <Link className="ah-button" href="/login">
                Sign in to buy
              </Link>
            )}
            {owner && (
              <Link
                className="ah-button"
                href={"/dashboard/artist/edit/" + item.id}
              >
                Edit artwork
              </Link>
            )}
            {(owner || profile?.role === "admin") && <Remove item={item} />}
          </div>
          {item.description && (
            <div className="shop-description">
              <h3>About the artwork</h3>
              <p className="whitespace-pre-wrap">{item.description}</p>
            </div>
          )}
          <dl>
            <div>
              <dt>Category</dt>
              <dd>
                <Link
                  className="underline"
                  href={{
                    pathname: "/browse",
                    query: { category: item.category },
                  }}
                >
                  {item.category}
                </Link>
              </dd>
            </div>
            <div>
              <dt>Edition</dt>
              <dd>{item.is_print ? "Print" : "One of a kind"}</dd>
            </div>
            <div>
              <dt>Listed</dt>
              <dd>
                {new Date(item.created_at).toLocaleDateString("en-US", {
                  dateStyle: "medium",
                  timeZone: "UTC",
                })}
              </dd>
            </div>
          </dl>
        </div>
      </section>
      <Comments key={id} id={id} buyer={profile?.role === "buyer"} />
    </>
  );
}
