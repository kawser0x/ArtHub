import Link from "next/link";
export default function Missing() {
  return (
    <div className="wrap info">
      <p className="eyebrow">ArtHub · 404</p>
      <h1>Page not found</h1>
      <p>This link may be incorrect or the listing may have been removed.</p>
      <Link className="ah-button" href="/browse">
        Browse artworks
      </Link>{" "}
      <Link className="ah-button" data-tone="secondary" href="/">
        Home
      </Link>
    </div>
  );
}
