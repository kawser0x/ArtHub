"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import Price from "../../components/Price";
type Order = {
  title: string;
  artworkId: string;
  amount: number;
  status: "pending" | "paid" | "expired" | "refunded";
  url: string | null;
};
export default function Status({
  id,
  cancel,
  buyer,
}: {
  id: string;
  cancel: boolean;
  buyer: string;
}) {
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let tries = 0;
    async function check() {
      try {
        const res = await fetch("/api/checkout/" + encodeURIComponent(id), {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        const result: Order = await res.json();
        if (!result.artworkId) throw Error();
        if (controller.signal.aborted) return;
        setOrder(result);
        setError(false);
        if (result.status === "pending") {
          if (!cancel && tries++ < 10) timer = setTimeout(check, 3000);
        } else
          sessionStorage.removeItem("order:" + buyer + ":" + result.artworkId);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [attempt, buyer, cancel, id]);
  const paid = order?.status === "paid";
  const pending = order?.status === "pending";
  return (
    <main className="wrap info space-y-5">
      <p className="eyebrow">ArtHub · Checkout</p>
      <h1 aria-live="polite">
        {error
          ? "Couldn’t verify payment"
          : !order
            ? "Checking payment…"
            : order.status === "refunded"
              ? "Payment refunded"
              : paid
                ? "Payment confirmed"
                : !pending
                  ? "Checkout expired"
                  : cancel
                    ? "Checkout canceled"
                    : "Payment pending"}
      </h1>
      {order && (
        <p>
          {order.title} · <Price cents={order.amount} />
        </p>
      )}
      {pending && (
        <p>
          {cancel
            ? "You left Stripe. Your reservation is still pending until it expires."
            : "Your order will appear in your gallery after verification."}
        </p>
      )}
      <div className="flex gap-3 flex-wrap">
        {(error || pending) && (
          <button
            className="ah-button"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Check again
          </button>
        )}
        {!error && pending && order.url && (
          <a className="ah-button" href={order.url}>
            Resume checkout
          </a>
        )}
        {order && !paid && (
          <Link
            className="ah-button"
            data-tone="secondary"
            href={"/artworks/" + order.artworkId}
          >
            Return to artwork
          </Link>
        )}
        <Link
          className="ah-button"
          data-tone="secondary"
          href="/dashboard/user"
        >
          Purchase history
        </Link>
      </div>
    </main>
  );
}
