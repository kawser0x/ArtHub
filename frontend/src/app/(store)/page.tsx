import Link from "next/link";
import Image from "next/image";
import Discovery from "../../components/Discovery";

export default function Home() {
  return (
    <>
      <section className="wrap hero">
        <div>
          <p className="eyebrow">The ArtHub collection</p>
          <h1>
            Discover &amp; buy <em>original art.</em>
          </h1>
          <p className="intro">
            Explore bold prints, quiet landscapes and new work from independent
            artists.
          </p>
          <Link className="ah-button cta" href="/browse">
            Browse artworks <span aria-hidden>→</span>
          </Link>
        </div>
        <figure>
          <Image
            priority
            unoptimized
            width={600}
            height={540}
            src="/art/coast.svg"
            alt="A vermilion sun over layered headlands and a turquoise inlet"
          />
          <figcaption>
            Saltwater <span>ArtHub Studio</span>
          </figcaption>
        </figure>
      </section>
      <Discovery />
    </>
  );
}
