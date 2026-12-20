import Image from "next/image";
import Link from "next/link";
import { ArtworkImage } from "../../components/Gallery";
import Price from "../../components/Price";
import { read, type Results } from "../../lib/catalog";
import "./home.css";

const steps = [
  [
    "Find a piece",
    "Search by title or artist. Open a work and enlarge the image to see the details.",
  ],
  [
    "Check the edition",
    "Look for the Original or Print label, then check the price and remaining stock.",
  ],
  [
    "Make it yours",
    "Sign in as a buyer and complete checkout. Revisit your purchases in your dashboard.",
  ],
];

const questions = [
  [
    "Can I browse without an account?",
    "Yes. You can explore the collection and artist pages as a guest. Sign in as a buyer to save favorites or make a purchase.",
  ],
  [
    "What’s the difference between originals and prints?",
    "An original sells once. An artist can offer several copies of a print, and each purchase reduces the available stock.",
  ],
  [
    "How do I find more work by one artist?",
    "Select the artist’s name on an artwork to open their profile and explore their other pieces.",
  ],
  [
    "How can I publish my own work?",
    "Choose Artist when you register with email. Verify your email, then open the artist dashboard to upload an image and set the price and stock.",
  ],
];

async function Spotlight() {
  const latest = await read<Results>("artworks?sort=newest&page=1").catch(
    () => null,
  );
  const work = latest?.items.find((item) => item.stock > 0);
  return (
    <section className="home-spotlight" aria-label="New arrivals">
      <div className="wrap home-split">
        <div className="home-frame">
          {work ? (
            <ArtworkImage item={work} />
          ) : (
            <Image
              unoptimized
              src="/art/coast.svg"
              width={600}
              height={540}
              alt="Layered cliffs beside a bay"
            />
          )}
        </div>
        <div>
          <p className="eyebrow">New arrivals</p>
          <h2>{work?.title ?? "Fresh from the studio"}</h2>
          {work ? (
            <>
              <Link className="shop-link" href={"/artists/" + work.artist}>
                {work.artist_name} <span aria-hidden>↗</span>
              </Link>
              <p className="home-description">{work.description}</p>
              <p className="home-edition">
                {work.is_print ? "Print" : "Original"} · {work.category} ·{" "}
                <Price cents={work.price_cents} />
              </p>
              <Link className="ah-button" href={"/artworks/" + work.id}>
                View artwork <span aria-hidden>→</span>
              </Link>
            </>
          ) : (
            <p className="home-description">
              Explore the collection in the order artists published their work.
            </p>
          )}
          <Link className="shop-link" href="/browse?sort=newest">
            See latest works <span aria-hidden>→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function HomeSections() {
  return (
    <div className="home-extras">
      <Spotlight />
      <section className="wrap home-budget">
        <h2>Browse by budget</h2>
        <div>
          {[50, 100, 250, 500].map((max) => (
            <Link key={max} href={"/browse?max=" + max}>
              Up to ${max} <span aria-hidden>↗</span>
            </Link>
          ))}
        </div>
      </section>
      <section className="wrap home-guide">
        <p className="eyebrow">Collector’s guide</p>
        <h2>Buying your first artwork</h2>
        <ol>
          {steps.map(([title, body], index) => (
            <li key={title}>
              <span aria-hidden>0{index + 1}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="wrap home-studio home-split">
        <div>
          <p className="eyebrow">For artists</p>
          <h2>Open your studio to collectors.</h2>
          <p>
            Share the story behind each piece, offer originals or prints and
            track sales in your artist dashboard.
          </p>
          <Link className="ah-button" href="/register?role=artist">
            Get started as an artist <span aria-hidden>→</span>
          </Link>
        </div>
        <Image
          unoptimized
          src="/art/orchard.svg"
          width={600}
          height={540}
          alt="Red fruit and green leaves against a golden background"
        />
      </section>
      <section className="wrap home-faq home-split">
        <div>
          <h2>Frequently asked questions</h2>
          <Link href="/contact" className="shop-link">
            Ask another question <span aria-hidden>→</span>
          </Link>
        </div>
        <div>
          {questions.map(([title, body]) => (
            <details key={title}>
              <summary>{title}</summary>
              <p>{body}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
