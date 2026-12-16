import Link from "next/link";
export default function About() {
  return (
    <section className="wrap info">
      <p className="eyebrow">About ArtHub</p>
      <h1>Meet the artists through their work.</h1>
      <p>
        ArtHub brings independent artists and collectors together. Explore the
        gallery by title or artist, compare prices, and find a piece that feels
        at home in your space.
      </p>
      <Link className="ah-button" href="/browse">
        Browse artworks →
      </Link>
    </section>
  );
}
