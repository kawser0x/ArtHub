import Link from "next/link";
export const metadata = { title: "Privacy Policy | ArtHub" };
const sections = [
  [
    "browsing",
    "Browsing and searches",
    "You can explore public artwork without an account. When you search or filter, your terms appear in the page URL and are sent to ArtHub’s server to find matching works. Anyone you share that URL with can see those terms.",
  ],
  [
    "accounts",
    "Accounts and sessions",
    "ArtHub uses your name, email address and role to manage your account. Session cookies keep you signed in. Your browser’s session storage can hold a pending verification email and checkout identifiers to help you resume an interrupted request.",
  ],
  [
    "publishing",
    "Artwork and comments",
    "Your artist name, published listings and buyer comments are public. Artwork and profile images are hosted by imgBB. Anyone with an image link may be able to view it, even after a listing is removed. You can edit or delete your own comments on available works.",
  ],
  [
    "payments",
    "Orders and billing",
    "Stripe handles checkout and card details. ArtHub records payment identifiers, amounts, purchases, refunds and subscription status to manage your gallery, purchase allowance and billing. Artists can see the buyer’s name in sales history. Removing a listing preserves its order history.",
  ],
  [
    "support",
    "Contact messages",
    "The contact form emails your name, email address, topic and message to the ArtHub team. We send a confirmation with a reference number to the address you provide and use that address to reply. The message may remain in the support inbox. Please leave out passwords, verification codes and card details.",
  ],
  [
    "choices",
    "Your choices",
    "Use profile settings to update your name or picture. Sign out on shared devices. For questions about your data or to request a correction or deletion, use the contact form and select Privacy.",
  ],
] as const;
export default function Privacy() {
  return (
    <div className="wrap editorial privacy-page">
      <header>
        <p className="eyebrow">ArtHub · Privacy</p>
        <h1>Privacy policy</h1>
        <p>Updated December 20, 2026</p>
      </header>
      <div className="policy-layout">
        <nav aria-label="Policy sections">
          <h2>On this page</h2>
          {sections.map(([id, title], i) => (
            <a key={id} href={"#" + id}>
              <span>0{i + 1}</span>
              {title}
            </a>
          ))}
        </nav>
        <div>
          {sections.map(([id, title, body], i) => (
            <section id={id} key={id}>
              <h2>
                <span>0{i + 1}</span>
                {title}
              </h2>
              <p>{body}</p>
            </section>
          ))}
          <Link href="/contact" className="ah-button">
            Contact ArtHub →
          </Link>
        </div>
      </div>
    </div>
  );
}
