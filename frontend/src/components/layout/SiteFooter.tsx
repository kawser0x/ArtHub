import Link from "next/link";
import FormField from "../ui/FormField";
import { links } from "./navigation";
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <strong className="brand">ArtHub</strong>
            <p>Original art by independent artists.</p>
            <a href="https://github.com/kawser0x/ArtHub">
              GitHub <span aria-hidden>↗</span>
            </a>
          </div>
          <nav aria-label="Footer">
            {links.map(({ href, label }) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
            <Link href="/privacy">Privacy</Link>
          </nav>
          <FormField
            label="ArtHub newsletter"
            type="email"
            placeholder="Email address"
            disabled
            hint="Subscriptions are currently unavailable."
          />
        </div>
        <div className="copyright flex flex-wrap justify-between">
          <span>© {new Date().getFullYear()} ArtHub</span>
          <a href="#top">Back to top ↑</a>
        </div>
      </div>
    </footer>
  );
}
