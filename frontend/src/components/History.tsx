"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Price from "./Price";
import { ArtworkImage } from "./Gallery";
type Row = {
  id: string;
  artwork: string;
  title: string;
  image_url: string;
  amount: number;
  counterpart: string;
  purchased_at: string;
  visible: boolean;
  status: "paid" | "refunded";
};
type Report = { items: Row[]; totalCents: number };
type Quota = {
  plan: string;
  used: number;
  held: number;
  remaining: number | null;
  billingStatus: string;
  end: string;
  cancelPending: boolean;
};
async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const r = await fetch("/api/me/" + path, { cache: "no-store", signal });
  if (!r.ok) throw Error();
  return r.json();
}
export default function History({ sales = false }: { sales?: boolean }) {
  const [report, setReport] = useState<Report>();
  const [quota, setQuota] = useState<Quota>();
  const [error, setError] = useState("");
  const [version, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    get<Report>(sales ? "sales" : "purchases", signal)
      .then(setReport)
      .catch(() => {
        if (!signal.aborted) setError("Couldn’t load history.");
      });
    if (!sales)
      get<Quota>("subscription", signal)
        .then(setQuota)
        .catch(() => {
          if (!signal.aborted) setError("Couldn’t load your allowance.");
        });
    return () => controller.abort();
  }, [sales, version]);
  const paid = report?.items.filter((r) => r.status !== "refunded") ?? [];
  const gallery = Array.from(new Map(paid.map((r) => [r.artwork, r])).values());
  return (
    <section className="my-8 space-y-6">
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            className="underline"
            onClick={() => {
              setError("");
              reload((n) => n + 1);
            }}
          >
            Retry
          </button>
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {report && (
          <div className="market-panel">
            <p className="eyebrow">
              {sales ? "Gross earnings" : "Total spent"}
            </p>
            <h2>
              <Price cents={report.totalCents} />
            </h2>
            <p>
              {paid.length} {sales ? "sales" : "purchases"}
            </p>
          </div>
        )}
        {quota && (
          <div className="market-panel">
            <p className="eyebrow">
              {quota.plan} ·{" "}
              {quota.billingStatus === "none"
                ? "Free membership"
                : quota.billingStatus}
            </p>
            <h2>{quota.remaining ?? "Unlimited"} remaining</h2>
            <p>
              {quota.used} purchased · {quota.held} reserved
            </p>
            <p>
              {quota.cancelPending ? "Ends" : "Resets"}{" "}
              {new Date(quota.end).toLocaleString()}
            </p>
          </div>
        )}
      </div>
      {!sales && report && (
        <>
          <h2>My gallery</h2>
          {gallery.length ? (
            <div className="catalog-grid">
              {gallery.map((r) => (
                <article key={r.artwork}>
                  <ArtworkImage item={r} />
                  <div className="p-4">
                    <h3>
                      {r.visible ? (
                        <Link href={"/artworks/" + r.artwork}>{r.title}</Link>
                      ) : (
                        r.title
                      )}
                    </h3>
                    <p>{r.counterpart}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Link href="/browse" className="underline">
              Browse artworks to start your collection
            </Link>
          )}
        </>
      )}
      <h2>{sales ? "Sales history" : "Purchase history"}</h2>
      {!report && !error && <p role="status">Loading history…</p>}
      {report &&
        (report.items.length ? (
          <div className="overflow-x-auto">
            <table className="works">
              <thead>
                <tr>
                  <th>Artwork</th>
                  <th>{sales ? "Buyer" : "Artist"}</th>
                  <th>Date</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {report.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {r.visible ? (
                        <Link
                          className="underline"
                          href={"/artworks/" + r.artwork}
                        >
                          {r.title}
                        </Link>
                      ) : (
                        r.title + " (archived)"
                      )}
                    </td>
                    <td>{r.counterpart}</td>
                    <td>{new Date(r.purchased_at).toLocaleDateString()}</td>
                    <td>
                      <Price cents={r.amount} />
                      {r.status === "refunded" && (
                        <span className="block text-sm">Refunded</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>{sales ? "No sales yet." : "No purchases yet."}</p>
        ))}
    </section>
  );
}
