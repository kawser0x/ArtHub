import Link from "next/link";
export default function Brand() {
  return (
    <Link className="brand" href="/">
      <svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true">
        <path fill="currentColor" d="M1 36V17a16 16 0 0132 0v19z" />
        <circle cx="18" cy="13" r="5" fill="var(--ah-on-primary)" />
        <path
          d="M1 21q16 0 24 15M10 36q7-14 23-16"
          fill="none"
          stroke="var(--ah-on-primary)"
          strokeWidth="2"
        />
      </svg>
      ArtHub
    </Link>
  );
}
