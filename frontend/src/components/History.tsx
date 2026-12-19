"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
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
  limit: number | null;
  billingStatus: string;
  end: string;
  cancelPending: boolean;
};
async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const r = await fetch("/api/me/" + path, { cache: "no-store", signal });
  if (!r.ok) throw Error();
  return r.json();
}
export default function History({
  sales = false,
  children,
}: {
  sales?: boolean;
  children?: ReactNode;
}) {
  const [report, setReport] = useState<Report>();
  const [quota, setQuota] = useState<Quota>();
  const [error, setError] = useState("");
  const [version, reload] = useState(0);
  const [filter, setFilter] = useState("all");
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
  const visible = report?.items.filter(
    (r) => filter === "all" || (r.status ?? "paid") === filter,
  );
  const refunded = (report?.items.length ?? 0) - paid.length;
  const distinct = new Set(paid.map((row) => row.artwork)).size;
  return (
    <section className="member-content">
      <nav className="member-nav" aria-label="Dashboard sections">
        <a href="#collection-panel">{sales ? "My artworks" : "My gallery"}</a>
        <a href="#orders">{sales ? "Sales history" : "Purchase history"}</a>
        {!sales && (
          <Link href="/dashboard/subscription">Plans &amp; billing</Link>
        )}
        <Link href="/dashboard/profile">Profile settings</Link>
      </nav>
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
      <div className="member-stats">
        {report && (
          <>
            <div className="member-balance">
              <p>{sales ? "Sales after refunds" : "Total spent"}</p>
              <Price cents={report.totalCents} />
              <small>All time · USD</small>
            </div>
            <div>
              <p>{sales ? "Works sold" : "Artworks collected"}</p>
              <strong>{sales ? paid.length : gallery.length}</strong>
              <small>
                {sales
                  ? distinct +
                    (distinct === 1
                      ? " distinct artwork"
                      : " distinct artworks")
                  : paid.length +
                    (paid.length === 1 ? " paid order" : " paid orders")}
              </small>
            </div>
            {sales && (
              <div>
                <p>Refunded orders</p>
                <strong>{refunded}</strong>
                <a href="#orders" onClick={() => setFilter("refunded")}>
                  View refunds →
                </a>
              </div>
            )}
          </>
        )}
        {quota && (
          <div className="member-plan">
            <p>
              <span>{quota.plan} plan</span> ·{" "}
              {quota.billingStatus === "none"
                ? "Monthly allowance"
                : quota.billingStatus.replaceAll("_", " ")}
            </p>
            <strong>
              {quota.remaining === null
                ? "Unlimited purchases"
                : quota.remaining + " remaining"}
            </strong>
            {quota.limit != null && (
              <progress
                aria-label="Purchase slots used"
                value={quota.used + quota.held}
                max={quota.limit}
              />
            )}
            <small>
              {quota.used} purchased · {quota.held} reserved
            </small>
            <small>
              {quota.cancelPending ? "Ends" : "Resets"}{" "}
              {new Date(quota.end).toLocaleString()}
            </small>
          </div>
        )}
      </div>
      {quota?.billingStatus === "past_due" && (
        <p role="alert">
          Payment overdue.{" "}
          <Link className="underline" href="/dashboard/subscription">
            Update billing to restore your plan
          </Link>
        </p>
      )}
      {children}
      {!sales && report && (
        <section id="collection-panel">
          <div className="member-heading">
            <h2>My gallery</h2>
            <Link className="ah-button" href="/browse">
              Browse artworks ↗
            </Link>
          </div>
          {gallery.length ? (
            <div className="member-gallery">
              {gallery.map((r) => (
                <article key={r.artwork}>
                  {r.visible ? (
                    <Link href={"/artworks/" + r.artwork}>
                      <ArtworkImage item={r} />
                    </Link>
                  ) : (
                    <ArtworkImage item={r} />
                  )}
                  <div className="p-4">
                    <h3>
                      {r.visible ? (
                        <Link href={"/artworks/" + r.artwork}>{r.title}</Link>
                      ) : (
                        r.title
                      )}
                    </h3>
                    <p>{r.counterpart}</p>
                    <small>
                      Collected {new Date(r.purchased_at).toLocaleDateString()}
                    </small>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="member-empty">
              Your purchased artworks will appear here.
            </p>
          )}
        </section>
      )}
      <section id="orders">
        <div className="member-heading">
          <h2>{sales ? "Sales history" : "Purchase history"}</h2>
          <select
            aria-label="Order status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All orders</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>
        {!report && !error && <p role="status">Loading history…</p>}
        {report &&
          (visible?.length ? (
            <div className="member-table">
              <table className="works">
                <thead>
                  <tr>
                    <th>Artwork</th>
                    <th>{sales ? "Buyer" : "Artist"}</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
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
                      <td data-label={sales ? "Buyer" : "Artist"}>
                        {r.counterpart}
                      </td>
                      <td data-label="Date">
                        {new Date(r.purchased_at).toLocaleDateString()}
                      </td>
                      <td data-label="Status">
                        <span
                          className="member-badge"
                          data-muted={r.status === "refunded"}
                        >
                          {r.status === "refunded" ? "Refunded" : "Paid"}
                        </span>
                      </td>
                      <td data-label="Amount">
                        <Price cents={r.amount} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="member-empty">
              {filter !== "all"
                ? "No matching orders."
                : sales
                  ? "No sales yet."
                  : "No purchases yet."}
            </p>
          ))}
      </section>
    </section>
  );
}
