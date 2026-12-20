import Link from "next/link";
import Brand from "./Brand";
import { links } from "./navigation";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div className="footer-intro">
            <Brand />
            <p>Discover original art and prints from independent artists.</p>
          </div>
          <nav aria-label="Footer">
            <div>
              <h2>Explore</h2>
              <Link href="/">Home</Link>
              <Link href="/browse">Browse artworks</Link>
              <Link href="/browse?sort=newest">New arrivals</Link>
            </div>
            <div>
              <h2>ArtHub</h2>
              {links
                .filter(({ href }) => href === "/about" || href === "/contact")
                .map(({ href, label }) => (
                  <Link key={href} href={href}>
                    {label}
                  </Link>
                ))}
              <Link href="/privacy">Privacy policy</Link>
            </div>
          </nav>
          <div className="footer-studio">
            <h2>For artists</h2>
            <Link href="/register?role=artist">
              Share your work <span aria-hidden>↗</span>
            </Link>
            <svg aria-hidden viewBox="0 0 280 84" fill="none">
              <circle cx="203" cy="26" r="22" fill="#ffb284" />
              <path d="M0 43Q55 0 134 41T280 35V84H0Z" fill="#54927e" />
              <path d="M0 58Q52 90 145 53T280 40V84H0Z" fill="#317362" />
              <path d="M0 70Q80 35 155 65T280 56V84H0Z" fill="#174d41" />
            </svg>
          </div>
        </div>
        <div className="copyright">
          <span>© {new Date().getFullYear()} ArtHub</span>
          <a href="https://github.com/kawser0x/ArtHub">
            GitHub <span aria-hidden>↗</span>
          </a>
          <a href="#top">
            Back to top <span aria-hidden>↑</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
