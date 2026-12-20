import Link from "next/link";
import Image from "next/image";
import Discovery from "../../components/Discovery";
import HomeSections from "./HomeSections";

export default function Home() {
  return (
    <>
      <section className="wrap shop-hero">
        <div>
          <p className="eyebrow">
            Independent artists · Original works & prints
          </p>
          <h1>
            Find art that <em>feels like you.</em>
          </h1>
          <p className="intro">
            Explore the collection, meet the artists and bring home a piece you
            love.
          </p>
          <form role="search" action="/browse" className="shop-search">
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              aria-label="Search artworks"
              type="search"
              name="q"
              maxLength={120}
              placeholder="Title or artist"
            />
            <button className="ah-button">Search</button>
          </form>
          <Link className="shop-link" href="/browse">
            Browse artworks <span aria-hidden>→</span>
          </Link>
        </div>
        <div className="shop-wall" aria-hidden="true">
          {["orchard", "crossing", "coast"].map((name) => (
            <div key={name}>
              <Image
                priority
                unoptimized
                width={600}
                height={540}
                src={"/art/" + name + ".svg"}
                alt=""
              />
            </div>
          ))}
        </div>
      </section>
      <Discovery />
      <HomeSections />
    </>
  );
}
