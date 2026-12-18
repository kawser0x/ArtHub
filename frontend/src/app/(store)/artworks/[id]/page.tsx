import Buy from "../../../../components/Buy";
import Comments from "../../../../components/Comments";
import Link from "next/link";
import { read } from "../../../../lib/catalog";
import { sessionProfile } from "../../../../lib/auth/session";
import { ArtworkImage, type Artwork } from "../../../../components/Gallery";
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
      <section className="wrap hero break-words">
        <figure>
          <ArtworkImage item={item} />
        </figure>
        <div className="min-w-0 space-y-5">
          <p className="eyebrow">
            {item.category} ·{" "}
            {new Date(item.created_at).toLocaleDateString("en-US", {
              dateStyle: "medium",
              timeZone: "UTC",
            })}
          </p>
          <h1>{item.title}</h1>
          <Link className="underline" href={"/artists/" + item.artist}>
            {item.artist_name}
          </Link>
          <p className="whitespace-pre-wrap">{item.description}</p>
          <p>
            <Price cents={item.price_cents} /> ·{" "}
            {item.stock ? item.stock + " in stock" : "Sold out"}
          </p>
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
      </section>
      <Comments key={id} id={id} buyer={profile?.role === "buyer"} />
    </>
  );
}
