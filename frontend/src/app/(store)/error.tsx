"use client";
export default function StoreError({ reset }: { reset: () => void }) {
  return (
    <section className="wrap info">
      <p role="alert">Couldn’t load the collection.</p>
      <button
        className="ah-button"
        onClick={() => {
          reset();
          window.location.reload();
        }}
      >
        Retry
      </button>
    </section>
  );
}
