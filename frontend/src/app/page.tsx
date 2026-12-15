import Image from "next/image";
import Gallery from "../components/Gallery";

export default function Home() {
  return (
    <main id="home">
      <header className="wrap flex items-center justify-between">
        <a className="brand" href="#home">
          <span aria-hidden>✳</span> ArtHub
        </a>
        <nav className="flex gap-6">
          <a href="#home">Home</a>
          <a href="#collection">Browse artworks</a>
        </nav>
      </header>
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
          <a className="cta" href="#collection">
            Browse artworks <span aria-hidden>↓</span>
          </a>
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
      <Gallery />
      <footer>
        <div className="wrap flex justify-between">
          <strong>ArtHub</strong>
          <a href="#home">Back to top ↑</a>
        </div>
      </footer>
    </main>
  );
}
