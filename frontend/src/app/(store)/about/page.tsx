import Link from "next/link";
import Image from "next/image";

export const metadata = { title: "About ArtHub" };
export default function About() {
  return (
    <div className="wrap editorial about-page">
      <section className="about-story">
        <div>
          <p className="eyebrow">About ArtHub</p>
          <h1>
            Art starts with <em>an artist.</em>
          </h1>
          <p className="lead">
            ArtHub brings independent artists and collectors together. Follow a
            painting back to its maker, explore their other work and find an
            original or print to collect.
          </p>
          <Link href="/browse" className="ah-button">
            Browse artworks <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="about-print">
          <Image
            priority
            unoptimized
            src="/art/orchard.svg"
            width={600}
            height={540}
            alt="An abstract orchard with deep green leaves and red fruit on yellow"
          />
        </div>
      </section>
      <section className="about-paths" aria-label="Using ArtHub">
        <div>
          <p className="eyebrow">For artists</p>
          <h2>Build your collection</h2>
          <p>
            Publish a work with its story and price. Offer one original or a run
            of prints, then track stock and sales in your dashboard.
          </p>
          <Link href="/register">Create an account →</Link>
        </div>
        <div>
          <p className="eyebrow">For collectors</p>
          <h2>Find your next piece</h2>
          <p>
            Search by artist or category, compare editions and take a closer
            look. After purchase, revisit your gallery and leave a comment for
            the artist.
          </p>
          <Link href="/browse">Explore the gallery →</Link>
        </div>
      </section>
      <aside>
        <h2>Questions about ArtHub?</h2>
        <Link className="ah-button" href="/contact">
          Contact us →
        </Link>
      </aside>
    </div>
  );
}
