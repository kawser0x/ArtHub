"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Price from "./Price";
import type { Artwork } from "./Gallery";
export default function Buy({ item, buyer }: { item: Artwork; buyer: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offer, setOffer] = useState<{ amount: number; url: string }>();
  async function checkout() {
    setBusy(true);
    setError("");
    try {
      const key = "order:" + buyer + ":" + item.id;
      const id = sessionStorage.getItem(key) ?? crypto.randomUUID();
      sessionStorage.setItem(key, id);
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": id },
        body: JSON.stringify({ artworkId: item.id }),
      });
      const data = await res.json();
      if (res.status === 409) {
        sessionStorage.removeItem(key);
        setError("Check your remaining allowance and artwork availability.");
        return;
      }
      if (!res.ok) throw Error();
      if (data.status !== "pending") {
        sessionStorage.removeItem(key);
        router.push("/checkout/return?checkout=" + data.id);
        return;
      }
      if (!data.url) throw Error();
      if (data.amount !== item.price_cents) {
        setOffer(data);
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError("Checkout unavailable. Retry to resume the same order.");
    } finally {
      setBusy(false);
    }
  }
  if (!open)
    return (
      <button className="ah-button" onClick={() => setOpen(true)}>
        Buy Now
      </button>
    );
  return (
    <section className="market-panel space-y-4">
      <h2>Order summary</h2>
      <p>1 × {item.title}</p>
      {offer && (
        <p role="alert">
          The price has changed. Review the updated total before continuing.
        </p>
      )}
      <p>
        Total USD · <Price cents={offer?.amount ?? item.price_cents} />
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-3 flex-wrap">
        <button
          className="ah-button"
          disabled={busy}
          onClick={() =>
            offer ? window.location.assign(offer.url) : checkout()
          }
        >
          {busy
            ? "Opening Stripe…"
            : error
              ? "Retry checkout"
              : "Continue to Stripe"}
        </button>
        <button
          disabled={busy}
          className="ah-button"
          data-tone="secondary"
          onClick={() => setOpen(false)}
        >
          Back
        </button>
      </div>
    </section>
  );
}
