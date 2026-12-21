"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import Price from "./Price";
import { ArtworkImage } from "./Gallery";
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
const icons = {
  analytics: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  users:
    "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M16 4a3.5 3.5 0 0 1 0 7 M18 14q4 1 4 6",
  artworks:
    "M3 3h18v18H3z M3 17l6-6 4 4 3-3 5 5 M17 7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
  transactions: "M3 7h18l-5-5 M21 17H3l5 5",
  audit: "M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l4 2",
  artists: "M9 14 19 3q4-2 2 2L11 16 M10 15c-4-3-6 0-6 3q0 2-2 3 12 1 8-6Z",
  refresh: "M20 10a8 8 0 1 0-1 7 M20 4v6h-6",
};
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
type Series = { label: string; units: number; cents: number };
type Metrics = {
  users: number;
  artists: number;
  sold: number;
  revenue: number;
  artwork: number;
  packs: number;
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
  stock: number;
  is_print: boolean;
  image_url: string;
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
                  <span>
                    {r.label} · {r.units} sold
                  </span>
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
  const share = data.revenue ? (100 * data.artwork) / data.revenue : 0;
  return (
    <>
      <div className="admin-stats">
        <div className="admin-total">
          <p>Revenue after refunds</p>
          <Price cents={data.revenue} />
          <small>All time · USD</small>
        </div>
        {(
          [
            ["users", "Registered users", data.users],
            ["artists", "Artists", data.artists],
            ["artworks", "Works sold", data.sold],
          ] as const
        ).map(([icon, label, value]) => (
          <div key={icon}>
            <span>
              <Icon name={icon} />
            </span>
            <p>{label}</p>
            <strong>{value.toLocaleString("en-US")}</strong>
          </div>
        ))}
      </div>
      <div className="admin-charts">
        <section className="market-panel">
          <h3>Revenue by source</h3>
          <div
            className="admin-ring"
            aria-hidden="true"
            style={{
              background: data.revenue
                ? `conic-gradient(var(--ah-primary) ${share}%,var(--ah-accent) 0)`
                : "var(--ah-subtle)",
            }}
          >
            <div>
              {data.revenue ? share.toFixed(1) + "%" : "—"}
              <small>Artwork</small>
            </div>
          </div>
          <p>
            Artwork <Price cents={data.artwork} />
          </p>
          <p>
            Subscriptions{" "}
            <Price cents={data.revenue - data.artwork - data.packs} />
          </p>
          <p>
            Publishing packs <Price cents={data.packs} />
          </p>
        </section>
        <div className="space-y-4 min-w-0">
          <Chart title="Artwork sales by month (UTC)" rows={data.months} />
          <Chart title="Artwork sales by category" rows={data.categories} />
        </div>
      </div>
    </>
  );
}
const heads = {
  users: ["Account", "Role", "Change role"],
  artworks: ["Artwork", "Artist", "Stock", "Price", "Moderation"],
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
                  <td data-label="Role">
                    <span className="admin-tag" data-kind={row.role}>
                      {row.role}
                    </span>
                  </td>
                  <td data-label="Change role">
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
                    <Link className="admin-work" href={"/artworks/" + row.id}>
                      <span aria-hidden="true">
                        <ArtworkImage item={row} />
                      </span>
                      <div>
                        {row.title}
                        <small>{row.is_print ? "Print" : "Original"}</small>
                      </div>
                    </Link>
                  </th>
                  <td data-label="Artist">{row.name}</td>
                  <td data-label="Stock">{row.stock}</td>
                  <td data-label="Price">
                    <Price cents={row.price_cents} />
                  </td>
                  <td data-label="Moderation">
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
                          "” will be hidden. The artist will be notified by email. Payment history will remain."
                        }
                        action="Remove listing"
                        onConfirm={() => save(row.id)}
                      />
                    )}
                  </td>
                </>
              ) : tab === "transactions" ? (
                <>
                  <th scope="row">
                    <code>{row.id}</code>
                  </th>
                  <td data-label="Type">
                    <span className="admin-tag" data-kind={row.kind}>
                      {row.kind}
                    </span>
                    {row.title && <small>{row.title}</small>}
                  </td>
                  <td data-label="Buyer">{row.name}</td>
                  <td data-label="Date (UTC)">{date(row)}</td>
                  <td data-label="Amount">
                    <Price cents={row.amount} />
                  </td>
                  <td data-label="Refund">
                    {!row.purchase ? (
                      "—"
                    ) : row.refund === "succeeded" ? (
                      <span className="admin-tag" data-kind="refund">
                        Refunded
                      </span>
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
                  <td data-label="Action">
                    <span className="admin-tag" data-kind={row.action}>
                      {row.action}
                    </span>
                  </td>
                  <td data-label="Target ID">{row.target}</td>
                  <td data-label="Change">
                    {row.previous} → {row.current_value}
                  </td>
                  <td data-label="Date (UTC)">{date(row)}</td>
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
          <Icon name="refresh" /> Refresh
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
                  transactions: "ID, buyer or artwork",
                  audit: "Admin email or target ID",
                }[tab]
              }
            />
          </label>
          {tab === "users" && (
            <label>
              Role
              <select name="role">
                <option value="">All roles</option>
                <option value="buyer">Buyer</option>
                <option value="artist">Artist</option>
                <option value="admin">Admin</option>
              </select>
            </label>
          )}
          {tab === "transactions" && (
            <>
              <label>
                Type
                <select name="kind">
                  <option value="">All types</option>
                  <option value="artwork">Artwork</option>
                  <option value="subscription">Subscription</option>
                  <option value="pack">Publishing pack</option>
                </select>
              </label>
              <label>
                Refund status
                <select name="refund">
                  <option value="">Any status</option>
                  <option value="succeeded">Refunded</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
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
      <nav aria-label="Administration" className="admin-nav">
        {(Object.keys(pages) as Tab[]).map((k) => (
          <button key={k} aria-pressed={k === tab} onClick={() => setTab(k)}>
            <Icon name={k} />
            {pages[k]}
          </button>
        ))}
      </nav>
      <Panel key={tab} tab={tab} />
    </div>
  );
}
