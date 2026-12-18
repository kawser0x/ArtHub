"use client";
import { useState, useEffect } from "react";
type Summary = {
  plan: string;
  remaining: number | null;
  used: number;
  held: number;
  end: string;
  managed: boolean;
  billingStatus: string;
  cancelPending: boolean;
};
const plans = [
  ["free", "Free", "$0", "3 purchases"],
  ["pro", "Pro", "$9.99", "9 purchases"],
  ["premium", "Premium", "$19.99", "Unlimited purchases"],
];
export default function Plans() {
  const [summary, setSummary] = useState<Summary>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/me/subscription", {
          cache: "no-store",
          signal: abort.signal,
        });
        if (!response.ok) throw Error();
        const value: Summary = await response.json();
        setSummary(value);
        if (value.managed)
          for (const id of ["pro", "premium"])
            sessionStorage.removeItem("billing:" + id);
      } catch {
        if (!abort.signal.aborted)
          setError("Billing is unavailable. Refresh to try again.");
      }
    }
    void load();
    return () => abort.abort();
  }, []);
  async function choose(plan?: string) {
    setBusy(true);
    setError("");
    try {
      const key = "billing:" + plan;
      const stored = sessionStorage.getItem(key);
      const requestId = stored || crypto.randomUUID();
      if (plan) sessionStorage.setItem(key, requestId);
      const res = await fetch(
        "/api/subscriptions/" + (plan ? "checkout" : "portal"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": requestId,
          },
          body: JSON.stringify({ plan }),
        },
      );
      const result = await res.json();
      if (result.status === "expired" || result.status === "paid")
        sessionStorage.removeItem(key);
      if (!res.ok || !result.url) {
        setError(
          res.status === 409
            ? "An existing subscription or pending checkout needs attention. Resume the same plan or refresh later."
            : "Refresh your billing status and try again.",
        );
        return;
      }
      window.location.assign(result.url);
    } catch {
      setError("Could not open Stripe. Try the same plan again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="my-8 space-y-6">
      {error && <p role="alert">{error}</p>}
      {summary ? (
        <div className="market-panel space-y-3">
          <p className="eyebrow">
            {summary.plan} ·{" "}
            {summary.billingStatus === "none"
              ? "No paid subscription"
              : summary.billingStatus}
          </p>
          <h2>{summary.remaining ?? "Unlimited"} purchases remaining</h2>
          <p>
            {summary.used} purchased · {summary.held} reserved ·{" "}
            {summary.cancelPending ? "Ends" : "Cycle ends"}{" "}
            {new Date(summary.end).toLocaleString()}
          </p>
          {summary.managed && (
            <button
              disabled={busy}
              className="ah-button"
              onClick={() => choose()}
            >
              Manage billing in Stripe
            </button>
          )}
        </div>
      ) : (
        !error && <p role="status">Checking your plan…</p>
      )}
      <div className="grid gap-5 md:grid-cols-3">
        {plans.map(([id, name, price, quota]) => (
          <article key={id} className="market-panel space-y-4">
            <h2>{name}</h2>
            <strong className="text-2xl">{price}</strong> / month
            <p>{quota} per cycle</p>
            {summary?.plan === id ? (
              <span className="eyebrow">Current plan</span>
            ) : (
              id !== "free" && (
                <button
                  className="ah-button"
                  disabled={!summary || busy}
                  onClick={() => choose(summary?.managed ? undefined : id)}
                >
                  {summary?.managed ? "Change in Stripe" : "Choose " + name}
                </button>
              )
            )}
          </article>
        ))}
      </div>
      <button
        className="ah-button"
        data-tone="secondary"
        onClick={() => window.location.reload()}
      >
        Refresh billing status
      </button>
    </section>
  );
}
