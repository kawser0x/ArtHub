"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { notify } from "./Toast";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArtworkImage, type Artwork } from "./Gallery";
import ImagePicker from "../features/uploads/ImagePicker";
import ConfirmDialog from "./ui/ConfirmDialog";
import Price from "./Price";
import { cents } from "../lib/money";

export function Remove({ item, done }: { item: Artwork; done?: () => void }) {
  const router = useRouter();
  const [error, setError] = useState(false);
  async function remove() {
    try {
      const res = await fetch("/api/artworks/" + item.id, { method: "DELETE" });
      if (!res.ok) throw Error();
      if (done) done();
      else router.replace("/dashboard/artist");
    } catch {
      setError(true);
    }
  }
  return (
    <>
      <ConfirmDialog
        destructive
        trigger="Remove"
        title="Remove artwork?"
        message={
          "“" +
          item.title +
          "” will disappear from the gallery. Its history will be kept."
        }
        action="Remove artwork"
        onConfirm={remove}
      />
      {error && <p role="alert">Couldn’t remove this work. Try again.</p>}
    </>
  );
}
function Editor({
  item,
  onSaved,
  onLimit,
}: {
  item?: Artwork;
  onSaved: () => void;
  onLimit?: () => void;
}) {
  const [isPrint, setPrint] = useState(item?.is_print ?? false);
  const [pending, setPending] = useState(false);
  const [upload, setUpload] = useState(item?.upload_id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || pending || !upload) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    const priceCents = cents(text("price"));
    if (!text("title") || !text("category") || !(priceCents > 0)) {
      setError(
        "Enter a title, category and positive USD price with up to two decimal places.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/artworks" + (item ? "/" + item.id : ""), {
        method: item ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: text("title"),
          description: text("description"),
          category: text("category"),
          priceCents,
          stock: Number(text("stock")),
          ...(!item ? { isPrint } : {}),
          uploadId: upload,
        }),
      });
      if (!res.ok) {
        if (
          onLimit &&
          res.status === 409 &&
          (await res.json()).error?.code === "PUBLICATION_LIMIT"
        ) {
          onLimit();
          return;
        }
        setError(
          res.status === 401
            ? "Sign in again before saving."
            : res.status === 404
              ? "The image or artwork is unavailable. Check your listing."
              : "Couldn’t save. Check your fields and try again.",
        );
        return;
      }
      onSaved();
    } catch {
      setError("Connection interrupted. Check your listings before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="market market-panel studio-editor" onSubmit={save}>
      <h2>{item ? "Edit artwork" : "Publish an artwork"}</h2>
      <fieldset disabled={busy} className="grid gap-5 mt-6 md:grid-cols-2">
        <div className="space-y-4">
          <label>
            Title
            <input
              name="title"
              required
              maxLength={120}
              defaultValue={item?.title}
            />
          </label>
          <label>
            Category
            <input
              name="category"
              placeholder="Oil painting"
              required
              maxLength={120}
              defaultValue={item?.category}
            />
          </label>
          <label>
            Description
            <textarea
              name="description"
              rows={4}
              maxLength={5000}
              defaultValue={item?.description}
            />
          </label>
          <label>
            Edition
            <select
              disabled={!!item}
              value={isPrint ? "print" : "original"}
              onChange={(e) => setPrint(e.target.value === "print")}
            >
              <option value="original">Original · one sale</option>
              <option value="print">Print · multiple copies</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label>
              Price (USD)
              <input
                required
                type="number"
                min="0.01"
                max="21474836.47"
                step="0.01"
                name="price"
                defaultValue={item ? (item.price_cents / 100).toFixed(2) : ""}
              />
            </label>
            <label>
              Stock
              <input
                required
                type="number"
                min="0"
                max={isPrint ? "1000000" : "1"}
                name="stock"
                defaultValue={item?.stock ?? 1}
              />
            </label>
          </div>
        </div>
        <div>
          {item && (
            <figure className="mb-4">
              <ArtworkImage item={item} />
              <figcaption>Current image</figcaption>
            </figure>
          )}
          <ImagePicker
            purpose="artwork"
            onChange={(value, waiting) => {
              setPending(waiting);
              setUpload(value?.uploadId ?? item?.upload_id);
            }}
          />
          {(!upload || pending) && (
            <p className="text-sm mt-2">Upload an image before saving.</p>
          )}
        </div>
        <div className="flex gap-3">
          <button className="ah-button" disabled={busy || pending || !upload}>
            {busy ? "Saving…" : item ? "Save changes" : "Publish artwork"}
          </button>
          {item && (
            <Link
              className="ah-button"
              data-tone="secondary"
              href="/dashboard/artist"
            >
              Cancel
            </Link>
          )}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
type Allowance = {
  used: number;
  freeLimit: number;
  remaining: number;
  purchased: number;
  packs: Record<string, number>;
};

function PublishingStatus({ quota }: { quota: Allowance }) {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState("");
  const keys = useRef<Record<string, string>>({});
  async function buy(size: string) {
    if (busy) return;
    setBusy(size);
    setError("");
    try {
      const key = (keys.current[size] ??= crypto.randomUUID());
      const response = await fetch("/api/publishing-packs/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ pack: Number(size) }),
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) throw Error();
      const order = await response.json();
      if (order.status === "paid") {
        window.location.replace("/dashboard/artist?pack=" + order.id);
        return;
      }
      if (order.status === "expired") {
        delete keys.current[size];
        setError("Checkout expired. Choose the pack again.");
        setBusy(undefined);
        return;
      }
      const url = new URL(order.url);
      if (url.origin !== "https://checkout.stripe.com") throw Error();
      window.location.assign(url.href);
    } catch {
      setError("Couldn’t open Stripe. Select the same pack to retry.");
      setBusy(undefined);
    }
  }
  const free = Math.max(0, quota.freeLimit - quota.used);
  return (
    <div className="studio-quota" id="publishing">
      <div>
        <h3>Free publications</h3>
        <strong>
          {free} of {quota.freeLimit} left
        </strong>
      </div>
      <progress
        aria-label="Free publications used"
        value={quota.freeLimit - free}
        max={quota.freeLimit}
      />
      <p>
        Your first {quota.freeLimit} artworks are free. Edits cost nothing.
        Removing a work won’t restore a credit.
      </p>
      {quota.purchased > 0 && (
        <p>
          <strong>{quota.remaining} publications remaining</strong> ·{" "}
          {quota.purchased} credits purchased
        </p>
      )}
      <section className="studio-packs">
        <h3>Publishing packs</h3>
        <p>
          One-time payments in USD. Credits never expire. Free publications are
          used first.
        </p>
        <ul>
          {Object.entries(quota.packs).map(([size, price]) => (
            <li key={size}>
              <strong>{size} more artworks</strong>
              <span>
                <Price cents={price} />
              </span>
              <button
                className="ah-button"
                disabled={!!busy}
                onClick={() => void buy(size)}
                aria-label={"Buy " + size + " publications"}
              >
                {busy === size ? "Opening Stripe…" : "Buy with Stripe"}
              </button>
            </li>
          ))}
        </ul>
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
export default function Studio({ editId }: { editId?: string }) {
  const [quota, setQuota] = useState<Allowance>();
  const router = useRouter();
  const [rows, setRows] =
    useState<(Artwork & { held: number; sold_original: boolean })[]>();
  const [creating, setCreating] = useState<boolean>();
  const [search, setSearch] = useState("");
  const [published, setPublished] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function checkReturn() {
      const url = new URL(window.location.href);
      const pack = url.searchParams.get("pack");
      if (!pack && !url.searchParams.has("packCancel")) return;
      let message = "Checkout canceled. No credits were added.";
      if (pack) {
        const response = await fetch(
          "/api/publishing-packs/" + encodeURIComponent(pack) + "/verify",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
            signal: controller.signal,
          },
        );
        if (!response.ok) throw Error();
        const result = await response.json();
        if (result.status === "pending") {
          if (!controller.signal.aborted)
            setNotice("Payment pending. Refresh to check your balance.");
          return;
        }
        message =
          result.status === "paid"
            ? "Payment verified. " + result.pack + " publishing credits added."
            : "Checkout expired. No credits were added.";
      }
      if (controller.signal.aborted) return;
      setNotice(message);
      url.searchParams.delete("pack");
      url.searchParams.delete("packCancel");
      window.history.replaceState(window.history.state, "", url);
    }
    checkReturn()
      .catch(() => {
        if (!controller.signal.aborted)
          setNotice(
            "Couldn’t verify checkout. Refresh to retry before paying again.",
          );
      })
      .then(() =>
        fetch("/api/me/artworks?include=allowance", {
          signal: controller.signal,
          cache: "no-store",
        }),
      )
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          if (!data.allowance || !Array.isArray(data.items)) throw Error();
          setQuota({ ...data.allowance, packs: data.packs });
          setRows(data.items);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);
  function reload(message: string) {
    setNotice(message);
    if (message) notify(message);
    setRows(undefined);
    setFailed(false);
    setAttempt((n) => n + 1);
  }
  const status = failed ? (
    <p role="alert">
      Couldn’t load artworks.{" "}
      <button className="underline" onClick={() => reload("")}>
        Retry
      </button>
    </p>
  ) : !rows ? (
    <p role="status">Loading artworks…</p>
  ) : null;
  if (editId) {
    const item = rows?.find((a) => a.id === editId);
    return (
      status ??
      (item ? (
        <Editor
          item={item}
          onSaved={() => router.replace("/dashboard/artist")}
        />
      ) : (
        <p>
          Artwork unavailable.{" "}
          <Link href="/dashboard/artist">Return to dashboard</Link>
        </p>
      ))
    );
  }
  const canPublish = !!rows && !!quota?.remaining;
  const expanded = canPublish && (creating ?? rows.length === 0);
  const filtered = rows?.filter((a) =>
    (a.title + " " + a.category)
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <section id="collection-panel">
      <div className="member-heading">
        <h2>My artworks {rows && <small>{rows.length}</small>}</h2>
        {!!rows?.length && (
          <Link className="underline" href={"/artists/" + rows[0].artist}>
            View public profile
          </Link>
        )}
        {canPublish && (
          <button
            type="button"
            className="ah-button"
            aria-expanded={expanded}
            aria-controls="new-work"
            onClick={() => setCreating(!expanded)}
          >
            {expanded ? "Hide form" : "+ New artwork"}
          </button>
        )}
      </div>
      {notice && (
        <p role="status" className="pack-notice">
          {notice}
        </p>
      )}
      {quota && <PublishingStatus quota={quota} />}
      <div id="new-work" hidden={!expanded}>
        {canPublish && (
          <Editor
            key={published}
            onLimit={() =>
              reload("No publications left. Choose a pack to publish more.")
            }
            onSaved={() => {
              setPublished((n) => n + 1);
              setCreating(false);
              setSearch("");
              reload("Artwork published.");
            }}
          />
        )}
      </div>

      {status}
      {rows?.length === 0 && <p>No artworks currently listed.</p>}
      {!!rows?.length && (
        <>
          <div className="studio-tools">
            <input
              type="search"
              aria-label="Search artworks"
              placeholder="Search title or category"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span>
              {rows.filter((a) => a.stock > a.held).length} available ·{" "}
              {rows.filter((a) => a.stock === 0).length} out of stock
            </span>
          </div>
          {!filtered?.length ? (
            <p className="member-empty">No matching artwork.</p>
          ) : (
            <div className="member-table">
              <table className="works">
                <thead>
                  <tr>
                    <th>Artwork</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Link
                          className="member-work"
                          href={"/artworks/" + a.id}
                        >
                          <span aria-hidden="true">
                            <ArtworkImage item={a} />
                          </span>
                          <div>
                            {a.title}
                            <small>
                              {a.category} · {a.is_print ? "Print" : "Original"}
                            </small>
                          </div>
                        </Link>
                      </td>
                      <td data-label="Price">
                        <Price cents={a.price_cents} />
                      </td>
                      <td data-label="Stock">
                        <span
                          className="member-badge"
                          data-muted={a.stock <= a.held}
                        >
                          {a.sold_original
                            ? "Sold"
                            : a.held
                              ? a.held +
                                " reserved · " +
                                (a.stock - a.held) +
                                " available"
                              : a.stock
                                ? a.stock + " in stock"
                                : "Out of stock"}
                        </span>
                      </td>
                      <td>
                        {!a.held && !a.sold_original && (
                          <Link
                            className="underline"
                            href={"/dashboard/artist/edit/" + a.id}
                          >
                            Edit
                          </Link>
                        )}{" "}
                        {!a.held ? (
                          <Remove
                            item={a}
                            done={() => {
                              setRows((list) =>
                                list?.filter((x) => x.id !== a.id),
                              );
                              setNotice("Artwork removed.");
                              notify("Artwork removed.");
                            }}
                          />
                        ) : (
                          "Reserved"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
