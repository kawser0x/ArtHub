"use client";
import Link from "next/link";
export default function Recovery({ reset }: { reset: () => void }) {
  return (
    <div className="wrap info">
      <p className="eyebrow">ArtHub</p>
      <h1>Unable to load this page</h1>
      <p role="alert">Check your connection, then try again.</p>
      <button
        className="ah-button"
        onClick={() => {
          reset();
          window.location.reload();
        }}
      >
        Retry
      </button>{" "}
      <Link className="ah-button" data-tone="secondary" href="/">
        Return home
      </Link>
    </div>
  );
}
