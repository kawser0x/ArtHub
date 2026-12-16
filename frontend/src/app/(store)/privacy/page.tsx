import Link from "next/link";
export default function Privacy() {
  return (
    <section className="wrap info">
      <p className="eyebrow">Privacy</p>
      <h1>Browsing ArtHub.</h1>
      <p>
        ArtHub requests the public collection and checks your session to show
        the correct dashboard link. Your search filters the loaded artworks in
        your browser.
      </p>
      <p>
        The newsletter field is disabled and collects no email addresses. Links
        to GitHub open an external service with its own privacy policy.
      </p>
      <Link className="ah-button" href="/contact">
        Contact the project
      </Link>
    </section>
  );
}
