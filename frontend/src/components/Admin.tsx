"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import Price from "./Price";
import ConfirmDialog from "./ui/ConfirmDialog";
import Skeleton from "./Skeleton";
import { notify } from "./Toast";

const pages = {
  analytics: "Overview",
  users: "Users",
  artworks: "Listings",
  transactions: "Transactions",
  audit: "Audit log",
};
type Tab = keyof typeof pages;
type Series = { label: string; units: number; cents: number };
type Metrics = {
  users: number;
  artists: number;
  sold: number;
  revenue: number;
  artwork: number;
  months: Series[];
  categories: Series[];
};
type Row = {
  id: string;
  name: string;
  role: string;
  email: string;
  email_verified: boolean;
  held: number;
  price_cents: number;
  title: string;
  kind: string;
  purchase?: string;
  refund?: "pending" | "failed" | "succeeded";
  amount: number;
  created_at: string;
  actor: string;
  target: string;
  previous: string;
  current_value: string;
  action: string;
};
type List = { items: Row[]; viewer: string; more: boolean };
function Chart({ title, rows }: { title: string; rows: Series[] }) {
  const max = rows.reduce((n, r) => Math.max(n, r.cents), 1);
  return (
    <section className="market-panel space-y-4">
      <h3>{title}</h3>
      {!rows.length ? (
        <p>No paid artwork orders yet.</p>
      ) : (
        <>
          <div aria-hidden="true" className="space-y-4">
            {rows.map((r) => (
              <div key={r.label}>
                <div className="flex justify-between gap-2 flex-wrap">
                  <span>{r.label}</span>
                  <Price cents={r.cents} />
                </div>
                <div className="track">
                  <div style={{ width: (100 * r.cents) / max + "%" }} />
                </div>
              </div>
            ))}
          </div>
          <details>
            <summary>View data table</summary>
            <table className="works">
              <caption>{title}</caption>
              <thead>
                <tr>
                  <th scope="col">Group</th>
                  <th scope="col">Sold</th>
                  <th scope="col">USD</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    <td>{r.units}</td>
                    <td>
                      <Price cents={r.cents} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
function Overview({ data }: { data: Metrics }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Users", data.users],
          ["Artists", data.artists],
          ["Works sold", data.sold],
          ["Gross revenue", <Price key="usd" cents={data.revenue} />],
        ].map(([label, value]) => (
          <div key={String(label)} className="market-panel">
            <p className="eyebrow">{label}</p>
            <div className="text-3xl mt-2">{value}</div>
          </div>
        ))}
      </div>
      <p>
        All time · Artwork <Price cents={data.artwork} /> · Subscriptions{" "}
        <Price cents={data.revenue - data.artwork} />
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Chart title="Artwork sales by month (UTC)" rows={data.months} />
        <Chart title="Artwork sales by category" rows={data.categories} />
      </div>
    </>
  );
}
const heads = {
  users: ["Account", "Role", "Change role"],
  artworks: ["Artwork", "Artist", "Price", "Moderation"],
  transactions: [
    "Transaction ID",
    "Type",
    "Buyer",
    "Date (UTC)",
    "Amount",
    "Refund",
  ],
  audit: ["Admin", "Action", "Target ID", "Change", "Date (UTC)"],
};
function RoleEditor({ row, save }: { row: Row; save: (role: string) => void }) {
  const [next, setNext] = useState(row.role);
  return (
    <div className="flex flex-wrap gap-2">
      <select
        aria-label={"Role for " + row.email}
        value={next}
        onChange={(e) => setNext(e.target.value)}
      >
        {["buyer", "artist", "admin"].map((role) => (
          <option key={role}>{role}</option>
        ))}
      </select>
      {next !== row.role && (
        <ConfirmDialog
          trigger="Review change"
          title="Change role?"
          message={
            row.email +
            " will change from " +
            row.role +
            " to " +
            next +
            ". Permissions change immediately."
          }
          action="Change role"
          onConfirm={() => save(next)}
        />
      )}
    </div>
  );
}
function Table({
  tab,
  list,
  save,
}: {
  tab: Exclude<Tab, "analytics">;
  list: List;
  save: (id: string, role?: string) => void;
}) {
  const date = (row: Row) =>
    new Date(row.created_at).toISOString().slice(0, 19).replace("T", " ");
  if (!list.items.length)
    return (
      <p role="status">
        No matching records. Clear filters or choose another section.
      </p>
    );
  return (
    <div
      className="table-scroll"
      tabIndex={0}
      role="region"
      aria-label={pages[tab]}
    >
      <table className="works">
        <thead>
          <tr>
            {heads[tab].map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.items.map((row) => (
            <tr key={row.id}>
              {tab === "users" ? (
                <>
                  <th scope="row">
                    {row.name}
                    <br />
                    <small>{row.email}</small>
                  </th>
                  <td>{row.role}</td>
                  <td>
                    {row.id === list.viewer ? (
                      "Your account"
                    ) : !row.email_verified ? (
                      "Unverified"
                    ) : (
                      <RoleEditor
                        key={row.role}
                        row={row}
                        save={(role) => save(row.id, role)}
                      />
                    )}
                  </td>
                </>
              ) : tab === "artworks" ? (
                <>
                  <th scope="row">
                    <Link className="underline" href={"/artworks/" + row.id}>
                      {row.title}
                    </Link>
                  </th>
                  <td>{row.name}</td>
                  <td>
                    <Price cents={row.price_cents} />
                  </td>
                  <td>
                    {row.held ? (
                      "Reserved"
                    ) : (
                      <ConfirmDialog
                        destructive
                        trigger="Remove"
                        title="Remove listing?"
                        message={
                          "“" +
                          row.title +
                          "” will be hidden. Payment history will remain."
                        }
                        action="Remove listing"
                        onConfirm={() => save(row.id)}
                      />
                    )}
                  </td>
                </>
              ) : tab === "transactions" ? (
                <>
                  <th scope="row">{row.id}</th>
                  <td>
                    {row.kind}
                    {row.title && " · " + row.title}
                  </td>
                  <td>{row.name}</td>
                  <td>{date(row)}</td>
                  <td>
                    <Price cents={row.amount} />
                  </td>
                  <td>
                    {!row.purchase ? (
                      "—"
                    ) : row.refund === "succeeded" ? (
                      "Refunded"
                    ) : row.refund === "pending" ? (
                      "Pending"
                    ) : (
                      <ConfirmDialog
                        destructive
                        trigger={
                          row.refund === "failed" ? "Retry refund" : "Refund"
                        }
                        title="Issue full refund?"
                        message={`Return $${(row.amount / 100).toFixed(2)} to ${row.name} for “${row.title}”? Once Stripe confirms the refund, one unit will return to stock. This cannot be undone.`}
                        action="Issue refund"
                        onConfirm={() => save(row.purchase!)}
                      />
                    )}
                  </td>
                </>
              ) : (
                <>
                  <th scope="row">{row.actor}</th>
                  <td>{row.action}</td>
                  <td>{row.target}</td>
                  <td>
                    {row.previous} → {row.current_value}
                  </td>
                  <td>{date(row)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Panel({ tab }: { tab: Tab }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [version, update] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data?: List | Metrics;
    error?: string;
  }>();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const url = "/api/admin/" + tab + "?page=" + page + "&" + query;
  const key = url + "#" + version;
  useEffect(() => {
    const control = new AbortController();
    fetch(url, { signal: control.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok)
          throw Error(
            r.status === 403
              ? "Admin access is required."
              : r.status === 400
                ? "Check the filter dates."
                : "Couldn’t load records.",
          );
        const data = await r.json();
        if (!control.signal.aborted) setResult({ key, data });
      })
      .catch((e) => {
        if (!control.signal.aborted)
          setResult({
            key,
            error: e instanceof TypeError ? "Connection failed." : e.message,
          });
      });
    return () => control.abort();
  }, [key, url]);
  const current = result?.key === key ? result : undefined;
  const list = current?.data as List | undefined;
  useEffect(() => {
    if (
      tab !== "transactions" ||
      !list?.items.some((row) => row.refund === "pending")
    )
      return;
    const timer = setTimeout(() => update((n) => n + 1), 10000);
    return () => clearTimeout(timer);
  }, [tab, list]);
  function filter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    new FormData(e.currentTarget).forEach((v, k) => {
      if (v) params.set(k, String(v));
    });
    setPage(1);
    setQuery(params.toString());
    update((n) => n + 1);
  }
  async function save(id: string, role?: string) {
    setSaving(true);
    setProblem("");
    try {
      if (tab === "transactions") {
        const res = await fetch("/api/admin/purchases/" + id + "/refund", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (!res.ok) throw Error();
        const { status } = await res.json();
        if (status === "failed")
          setProblem("Refund failed. Stock has not changed.");
        else
          notify(
            status === "succeeded"
              ? "Refund issued and stock restored."
              : "Refund pending Stripe confirmation.",
          );
        update((n) => n + 1);
        return;
      }
      const res = await fetch(
        "/api/admin/" + (role ? "users/" + id + "/role" : "artworks/" + id),
        {
          method: role ? "PATCH" : "DELETE",
          headers: role ? { "Content-Type": "application/json" } : undefined,
          body: role ? JSON.stringify({ role }) : undefined,
        },
      );
      if (!res.ok) throw Error();
      document.getElementById("admin-heading")?.focus();
      notify(role ? "Role updated." : "Listing removed.");
      if (!role && page > 1 && list?.items.length === 1) setPage(page - 1);
      update((n) => n + 1);
    } catch {
      setProblem(
        tab === "transactions"
          ? "Couldn’t confirm the refund. Refresh transactions to check its status."
          : "Couldn’t save. Refresh to check current access or reservations.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between">
        <h2 id="admin-heading" tabIndex={-1}>
          {pages[tab]}
        </h2>
        <button
          className="ah-button"
          data-tone="secondary"
          onClick={() => {
            setProblem("");
            update((n) => n + 1);
          }}
        >
          Refresh
        </button>
      </div>
      {tab !== "analytics" && (
        <form
          className="market admin-filters"
          onSubmit={filter}
          onReset={() => {
            setQuery("");
            setPage(1);
          }}
        >
          <label>
            Search
            <input
              type="search"
              name="q"
              maxLength={120}
              placeholder={
                {
                  users: "Name or email",
                  artworks: "Title or artist",
                  transactions: "ID or buyer",
                  audit: "Admin email or target ID",
                }[tab]
              }
            />
          </label>
          {tab === "transactions" && (
            <>
              <label>
                Type
                <select name="kind">
                  <option value="">All types</option>
                  <option value="artwork">Artwork</option>
                  <option value="subscription">Subscription</option>
                </select>
              </label>
              <label>
                From (UTC)
                <input type="date" name="from" />
              </label>
              <label>
                To (UTC)
                <input type="date" name="to" />
              </label>
            </>
          )}
          <button className="ah-button">Apply filters</button>
          <button className="ah-button" data-tone="secondary" type="reset">
            Clear filters
          </button>
        </form>
      )}
      {problem && <p role="alert">{problem}</p>}
      {!current ? (
        <Skeleton />
      ) : current.error ? (
        <p role="alert">
          {current.error}{" "}
          <button className="underline" onClick={() => update((n) => n + 1)}>
            Retry
          </button>
        </p>
      ) : tab === "analytics" ? (
        <Overview data={current.data as Metrics} />
      ) : (
        list && (
          <>
            <fieldset disabled={saving} className="min-w-0">
              <Table list={list} tab={tab} save={save} />
            </fieldset>
            {(page > 1 || list.more) && (
              <div className="flex items-center gap-3 flex-wrap">
                {page > 1 && (
                  <button
                    className="ah-button"
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </button>
                )}
                Page {page}
                {list.more && (
                  <button
                    className="ah-button"
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </button>
                )}
              </div>
            )}
          </>
        )
      )}
    </section>
  );
}
export default function Admin() {
  const [tab, setTab] = useState<Tab>("analytics");
  return (
    <div className="admin space-y-6 mb-8">
      <nav aria-label="Administration" className="flex flex-wrap gap-2">
        {(Object.keys(pages) as Tab[]).map((k) => (
          <button
            key={k}
            className="ah-button"
            data-tone={k === tab ? "primary" : "secondary"}
            aria-pressed={k === tab}
            onClick={() => setTab(k)}
          >
            {pages[k]}
          </button>
        ))}
      </nav>
      <Panel key={tab} tab={tab} />
    </div>
  );
}
