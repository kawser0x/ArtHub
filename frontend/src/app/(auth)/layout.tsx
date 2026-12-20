import Brand from "../../components/layout/Brand";
import Image from "next/image";
import Link from "next/link";
import "./auth.css";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="auth-page">
      <div className="auth-shell">
        <div className="auth-art">
          <Brand />
          <div className="auth-print">
            <Image
              priority
              unoptimized
              src="/art/coast.svg"
              width={600}
              height={540}
              alt="A warm sun over layered green cliffs and a quiet bay"
            />
          </div>
          <div className="auth-caption">
            <strong>Saltwater</strong>
            <span>ArtHub Studio</span>
          </div>
        </div>
        <div className="auth-panel">{children}</div>
      </div>
      <nav className="auth-footer" aria-label="Support">
        <Link href="/browse">Browse artworks</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/privacy">Privacy policy</Link>
      </nav>
    </main>
  );
}
